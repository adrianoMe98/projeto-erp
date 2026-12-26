import { createHmac, timingSafeEqual } from "node:crypto";
import { isUuid } from "./chamados";
import { decimalMonetario } from "./financeiro";

const url = "https://api.mercadopago.com/v1/orders";
const ordemValida = /^ORD[A-Z0-9]{10,50}$/;
const transacaoValida = /^PAY[A-Z0-9]{10,50}$/;
const validadePix = 24 * 60 * 60 * 1000;

type Objeto = Record<string, unknown>;
function objeto(dado: unknown): Objeto {
  return dado && typeof dado === "object" && !Array.isArray(dado)
    ? (dado as Objeto)
    : {};
}

function centavos(valor: unknown) {
  return typeof valor === "string" && /^\d{1,8}(?:\.\d{1,2})?$/.test(valor)
    ? decimalMonetario(valor)
    : null;
}

export function ordemPixTeste(dados: unknown, recebedor: string) {
  const ordem = objeto(dados);
  const pagamentos = objeto(ordem.transactions).payments;
  if (!Array.isArray(pagamentos) || pagamentos.length !== 1) return null;
  const pagamento = objeto(pagamentos[0]);
  const meio = objeto(pagamento.payment_method);
  const valor = centavos(ordem.total_amount);
  const criada = Date.parse(String(ordem.created_date));
  const atualizada = Date.parse(String(ordem.last_updated_date));
  if (
    typeof ordem.id !== "string" ||
    !ordemValida.test(ordem.id) ||
    typeof pagamento.id !== "string" ||
    !transacaoValida.test(pagamento.id) ||
    !isUuid(ordem.external_reference) ||
    String(ordem.user_id) !== recebedor ||
    ordem.type !== "online" ||
    ordem.country_code !== "BRA" ||
    (ordem.currency_id != null && ordem.currency_id !== "BRL") ||
    ordem.live_mode === true ||
    meio.id !== "pix" ||
    meio.type !== "bank_transfer" ||
    !valor ||
    valor !== centavos(pagamento.amount) ||
    !Number.isFinite(criada) ||
    !Number.isFinite(atualizada) ||
    atualizada < criada ||
    atualizada > Date.now() + 5 * 60_000
  )
    return null;
  // A URL de teste é a evidência positiva do ambiente quando a API omite live_mode.
  let sandbox = ordem.live_mode === false;
  if (typeof meio.ticket_url === "string") {
    try {
      const ticket = new URL(meio.ticket_url);
      sandbox ||=
        ticket.origin === "https://www.mercadopago.com.br" &&
        ticket.pathname.startsWith("/sandbox/payments/");
    } catch {
      return null;
    }
  }
  let estado: "pendente" | "paga" | "encerrada";
  if (
    ordem.status === "processed" &&
    ordem.status_detail === "accredited" &&
    pagamento.status === "processed" &&
    pagamento.status_detail === "accredited" &&
    centavos(ordem.total_paid_amount) === valor &&
    centavos(pagamento.paid_amount) === valor
  ) {
    estado = "paga";
  } else if (
    ["canceled", "failed", "refunded", "charged_back"].includes(
      String(ordem.status),
    )
  ) {
    estado = "encerrada";
  } else if (
    ordem.status === "action_required" &&
    ordem.status_detail === "waiting_transfer" &&
    pagamento.status === "action_required" &&
    pagamento.status_detail === "waiting_transfer"
  ) {
    estado = "pendente";
  } else {
    return null;
  }
  const codigo =
    estado === "pendente" &&
    ordem.status_detail === "waiting_transfer" &&
    typeof meio.qr_code === "string" &&
    /^000201[ -~]{14,1018}$/.test(meio.qr_code)
      ? meio.qr_code
      : undefined;
  return {
    id: ordem.id,
    transacao: pagamento.id,
    ref: ordem.external_reference,
    valor,
    estado,
    sandbox,
    codigo,
    atualizada: new Date(atualizada).toISOString(),
    expira: new Date(criada + validadePix).toISOString(),
  };
}

export function chaveWebhook(url: string, headers: Headers, secret: string) {
  const params = new URL(url).searchParams;
  const ids = params.getAll("data.id");
  const id = ids[0] ?? "";
  const requestId = headers.get("x-request-id") ?? "";
  const assinatura = headers.get("x-signature") ?? "";
  if (
    ids.length !== 1 ||
    params.get("type") !== "order" ||
    !ordemValida.test(id) ||
    !/^[\w-]{1,128}$/.test(requestId) ||
    assinatura.length > 300
  )
    return null;
  const campos = assinatura.split(",").map((campo) => campo.trim());
  const ts = campos.filter((campo) => campo.startsWith("ts="));
  const v1 = campos.filter((campo) => campo.startsWith("v1="));
  if (ts.length !== 1 || v1.length !== 1) return null;
  const tempo = ts[0].slice(3);
  const hex = v1[0].slice(3);
  if (!/^\d{10}(?:\d{3})?$/.test(tempo) || !/^[0-9a-f]{64}$/i.test(hex))
    return null;
  const manifesto = `id:${id.toLowerCase()};request-id:${requestId};ts:${tempo};`;
  const esperado = createHmac("sha256", secret).update(manifesto).digest();
  // A consulta lê o estado atual e o banco torna reenvios idempotentes.
  return timingSafeEqual(esperado, Buffer.from(hex, "hex")) ? id : null;
}

export function apiMercadoPago(token: string, requisicao = fetch) {
  async function solicitar(path: string, opcoes?: RequestInit) {
    const resposta = await requisicao(url + path, {
      ...opcoes,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        ...opcoes?.headers,
      },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(7500),
    });
    if (!resposta.ok) throw new Error("O Mercado Pago não retornou a ordem.");
    return (await resposta.json()) as unknown;
  }

  return {
    criar(ref: string, valor: string) {
      return solicitar("", {
        method: "POST",
        headers: { "X-Idempotency-Key": ref },
        body: JSON.stringify({
          type: "online",
          processing_mode: "automatic",
          external_reference: ref,
          total_amount: valor,
          payer: { email: "test_payer@example.com", first_name: "APRO" },
          transactions: {
            payments: [
              {
                amount: valor,
                expiration_time: "PT24H",
                payment_method: { id: "pix", type: "bank_transfer" },
              },
            ],
          },
        }),
      });
    },
    consultar(id: string) {
      if (!ordemValida.test(id))
        throw new Error("Identificador de ordem inválido.");
      return solicitar("/" + id);
    },
  };
}
