import { describe, expect, it } from "vitest";
import { formatoCronometro, parseApontamento, parseChamado } from "./chamados";

function form(valores: Record<string, string>) {
  const dados = new FormData();
  for (const [chave, valor] of Object.entries(valores)) dados.set(chave, valor);
  return dados;
}

describe("chamados e horas", () => {
  it("aplica os limites do formulário de chamado do Django", () => {
    expect(() =>
      parseChamado(form({ titulo: "Oi", descricao: "Falha em produção" })),
    ).toThrow(/título/);
    expect(() =>
      parseChamado(form({ titulo: "Suporte", descricao: " curta " })),
    ).toThrow(/10 caracteres/);
    expect(() =>
      parseChamado(
        form({ titulo: "a".repeat(201), descricao: "Falha em produção" }),
      ),
    ).toThrow(/título/);
    expect(
      parseChamado(
        form({ titulo: " Suporte ", descricao: " Falha em produção " }),
      ),
    ).toEqual({
      titulo: "Suporte",
      descricao: "Falha em produção",
    });
  });

  it.each(["-1", "0", "0,001", "100000", "1e2"])(
    "rejeita o tempo manual inválido %s",
    (tempo_gasto) => {
      const dados = form({ descricao_atividade: "Diagnóstico", tempo_gasto });
      expect(() => parseApontamento(dados)).toThrow(/tempo em horas/);
    },
  );

  it("aceita vírgula decimal e exibe o cronômetro sem reiniciar em 24 h", () => {
    expect(
      parseApontamento(
        form({ descricao_atividade: "Diagnóstico", tempo_gasto: "1,50" }),
      ).tempo_gasto,
    ).toBe(1.5);
    expect(formatoCronometro(90723)).toBe("25:12:03");
  });
});
