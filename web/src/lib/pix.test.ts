import { describe, expect, it } from "vitest";
import { codigoPixSimulado, estadoPix, lerEventoPix } from "./pix";

const txid = "A123456789012345678901234567890B";
const evento = {
  event_id: "evento-1",
  event_type: "pix.paid",
  txid,
  amount: "150.00",
};

describe("Pix simulado", () => {
  it("usa o formato de simulação do Django", () => {
    expect(codigoPixSimulado({ txid, valor: 150.1 })).toBe(
      "PIX-SIMULADO|TXID=" + txid + "|VALOR=150.10|NAO-PAGAVEL",
    );
  });
  it("normaliza o valor decimal e o TXID do webhook", () => {
    expect(
      lerEventoPix({ ...evento, txid: txid.toLowerCase(), amount: 150 }),
    ).toMatchObject({
      p_evento: "evento-1",
      p_txid: txid,
      p_valor: "150.00",
    });
  });
  it.each([
    { event_type: "pix.charge" },
    { amount: "150.001" },
    { amount: "150,00" },
    { paid_at: "2026-02-30T12:00:00Z" },
    { paid_at: "2026-12-09T12:00:00" },
    { event_id: "" },
  ])("rejeita o evento inválido %j", (alteracao) => {
    expect(lerEventoPix({ ...evento, ...alteracao })).toBeNull();
  });
  it("exibe prazo vencido sem substituir o estado pago", () => {
    const agora = Date.parse("2026-12-08T12:00:00Z");
    const expira_em = "2026-12-08T12:00:00Z";
    expect(estadoPix({ status: "pendente", expira_em }, agora)).toBe(
      "expirada",
    );
    expect(estadoPix({ status: "paga", expira_em }, agora)).toBe("paga");
  });
});
