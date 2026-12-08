import { dataValida, decimalMonetario } from "./financeiro";
import type { CobrancaPix, StatusPix } from "./pix.types";

export const estadosPix: Record<StatusPix, string> = {
  pendente: "Pendente",
  paga: "Paga",
  expirada: "Expirada",
  cancelada: "Cancelada",
};

export function estadoPix(
  cobranca: Pick<CobrancaPix, "status" | "expira_em">,
  agora = Date.now(),
): StatusPix {
  return cobranca.status === "pendente" &&
    Date.parse(cobranca.expira_em) <= agora
    ? "expirada"
    : cobranca.status;
}

export function codigoPixSimulado(
  cobranca: Pick<CobrancaPix, "txid" | "valor">,
) {
  return (
    "PIX-SIMULADO|TXID=" +
    cobranca.txid +
    "|VALOR=" +
    cobranca.valor.toFixed(2) +
    "|NAO-PAGAVEL"
  );
}

export function lerEventoPix(valor: unknown) {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const { event_id, event_type, txid, amount, paid_at } = valor as Record<
    string,
    unknown
  >;
  const evento = typeof event_id === "string" ? event_id.trim() : "";
  const cobranca = typeof txid === "string" ? txid.trim().toUpperCase() : "";
  const bruto =
    typeof amount === "string" || typeof amount === "number"
      ? String(amount)
      : "";
  const total = /^\d{1,8}(?:\.\d{1,2})?$/.test(bruto)
    ? decimalMonetario(bruto)
    : null;
  if (
    !evento ||
    Array.from(evento).length > 100 ||
    event_type !== "pix.paid" ||
    !/^[0-9A-F]{32}$/.test(cobranca) ||
    !total
  )
    return null;
  let horario: string | undefined;
  if (paid_at !== undefined && paid_at !== null) {
    if (
      typeof paid_at !== "string" ||
      !dataValida(paid_at.slice(0, 10)) ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(
        paid_at,
      ) ||
      !Number.isFinite(Date.parse(paid_at))
    )
      return null;
    horario = paid_at;
  }
  return {
    p_evento: evento,
    p_txid: cobranca,
    p_valor: total,
    p_pago_em: horario,
  };
}
