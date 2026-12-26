import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { apiMercadoPago, chaveWebhook, ordemPixTeste } from "./mercado-pago";
import { lerAlertas } from "./monitoramento";

const id = "ORD000000000001";
const ref = "ac9a8003-986a-49cb-ae42-1d899990841c";
const pendente = {
  id,
  external_reference: ref,
  country_code: "BRA",
  type: "online",
  user_id: "888",
  total_amount: "125.55",
  created_date: "2026-01-01T00:00:00Z",
  last_updated_date: "2026-01-01T00:01:00Z",
  status: "action_required",
  status_detail: "waiting_transfer",
  transactions: {
    payments: [
      {
        id: "PAY000000000001",
        amount: "125.55",
        status: "action_required",
        status_detail: "waiting_transfer",
        payment_method: {
          id: "pix",
          type: "bank_transfer",
          ticket_url:
            "https://www.mercadopago.com.br/sandbox/payments/123/ticket",
          qr_code: "000201EXEMPLO-FICTICIO",
        },
      },
    ],
  },
};

describe("Pix de teste do Mercado Pago", () => {
  it("valida o recebedor, a moeda e a evidência de teste", () => {
    expect(ordemPixTeste(pendente, "888")).toMatchObject({
      estado: "pendente",
      sandbox: true,
      codigo: "000201EXEMPLO-FICTICIO",
    });
    expect(ordemPixTeste(pendente, "889")).toBeNull();
    expect(ordemPixTeste({ ...pendente, live_mode: true }, "888")).toBeNull();
    expect(
      ordemPixTeste({ ...pendente, currency_id: "ARS" }, "888"),
    ).toBeNull();
  });
  it("só confirma com ordem e transação aprovadas e montantes coincidentes", () => {
    const paga = {
      ...pendente,
      status: "processed",
      status_detail: "accredited",
      total_paid_amount: "125.55",
      transactions: {
        payments: [
          {
            ...pendente.transactions.payments[0],
            status: "processed",
            status_detail: "accredited",
            paid_amount: "125.55",
          },
        ],
      },
    };
    expect(ordemPixTeste(paga, "888")).toMatchObject({
      estado: "paga",
      codigo: undefined,
    });
    expect(
      ordemPixTeste({ ...paga, total_paid_amount: "125.54" }, "888"),
    ).toBeNull();
  });
  it("gera uma POST idempotente sem e-mail do cliente", async () => {
    const http = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(pendente));
    await apiMercadoPago("token-ficticio", http).criar(ref, "125.55");
    const [url, opcoes] = http.mock.calls[0];
    expect(url).toBe("https://api.mercadopago.com/v1/orders");
    expect(new Headers(opcoes?.headers).get("x-idempotency-key")).toBe(ref);
    expect(JSON.parse(String(opcoes?.body))).toMatchObject({
      external_reference: ref,
      payer: { email: "test_payer@example.com", first_name: "APRO" },
    });
  });
  it("verifica assinatura da notificação usando o ID e o identificador da solicitação", () => {
    const alvo = "https://example.test/webhook?type=order&data.id=" + id;
    const segredo = "segredo-exemplo";
    const ts = "1767225600000";
    const assinatura = createHmac("sha256", segredo)
      .update(`id:${id.toLowerCase()};request-id:r-1;ts:${ts};`)
      .digest("hex");
    const headers = new Headers({
      "x-request-id": "r-1",
      "x-signature": `ts=${ts},v1=${assinatura}`,
    });
    expect(chaveWebhook(alvo, headers, segredo)).toBe(id);
    expect(chaveWebhook(alvo + "&data.id=" + id, headers, segredo)).toBeNull();
    expect(chaveWebhook(alvo, headers, "outro segredo")).toBeNull();
  });
});

describe("alertas de equipamentos", () => {
  it("usa somente alertas abertos de equipamentos autorizados", () => {
    const aviso = {
      status: "firing",
      startsAt: "2026-12-24T13:00:00.123456789Z",
      fingerprint: "aaaa0000bbbb1111",
      labels: { erp_equipamento_id: ref, alertname: "NodeDown" },
      annotations: { description: "Detalhes fora do ERP" },
    };
    const dados = {
      version: "4",
      alerts: [aviso, { ...aviso, status: "resolved" }],
    };
    expect(lerAlertas(dados, new Set())).toEqual([]);
    expect(lerAlertas(dados, new Set([ref]))).toEqual([
      {
        p_equipamento: ref,
        p_fingerprint: aviso.fingerprint,
        p_inicio: aviso.startsAt,
        p_alerta: "NodeDown",
      },
    ]);
  });
});
