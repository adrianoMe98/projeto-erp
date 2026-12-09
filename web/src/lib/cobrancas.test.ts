import { describe, expect, it } from "vitest";
import {
  competenciaMensal,
  estadoDaCobranca,
  mensagemCobranca,
  telefoneCobranca,
} from "./cobrancas";

describe("cobranças mensais", () => {
  it("valida competência e normaliza apenas um telefone internacional explícito", () => {
    expect(competenciaMensal("2032-02")).toBe("2032-02-01");
    expect(competenciaMensal("2032-13")).toBeNull();
    expect(telefoneCobranca("+55 (85) 99999-9999")).toBe("+5585999999999");
    expect(telefoneCobranca("85999999999")).toBeNull();
  });

  it("classifica por vencimento e prioriza baixa registrada", () => {
    const hoje = "2032-02-28";
    expect(
      estadoDaCobranca({ status: "A", data_vencimento: "2032-02-27" }, hoje),
    ).toBe("atrasado");
    expect(estadoDaCobranca({ status: "A", data_vencimento: hoje }, hoje)).toBe(
      "vence_hoje",
    );
    expect(
      estadoDaCobranca({ status: "T", data_vencimento: "2032-02-29" }, hoje),
    ).toBe("a_vencer");
    expect(
      estadoDaCobranca({ status: "P", data_vencimento: "2032-02-27" }, hoje),
    ).toBe("pago");
  });

  it("prepara um lembrete com o vencimento e a chave informada", () => {
    const item = {
      estado: "atrasado",
      nome_fantasia: "Empresa Exemplo",
      referencia: "02/2032",
      valor: 125.5,
      data_vencimento: "2032-02-29",
    } as const;
    expect(mensagemCobranca(item)).toContain("29/02/2032");
    expect(mensagemCobranca(item)).not.toContain("Chave Pix");
    expect(mensagemCobranca(item, "exemplo@example.test")).toContain(
      "exemplo@example.test",
    );
  });
});
