import { describe, expect, it } from "vitest";
import {
  dataValida,
  decimalMonetario,
  limitePdf,
  nomeArquivoPdf,
  validarPdf,
} from "./financeiro";
import { interpretarModelo } from "./modelo-contrato";

describe("dados financeiros", () => {
  it("normaliza valores monetários sem aritmética de ponto flutuante", () => {
    expect(decimalMonetario("1.234,56")).toBe("1234.56");
    expect(decimalMonetario("1234.5")).toBe("1234.50");
    expect(decimalMonetario("99.999.999,99")).toBe("99999999.99");
    expect(decimalMonetario("0,01")).toBe("0.01");
  });

  it.each(["0", "-10,00", "1.234,567", "100000000,00", "1e4", "1,"])(
    "rejeita o valor inválido %s",
    (valor) => {
      expect(decimalMonetario(valor)).toBeNull();
    },
  );

  it("reconhece o dia bissexto sem ajustar silenciosamente datas inválidas", () => {
    expect(dataValida("2028-02-29")).toBe(true);
    expect(dataValida("2029-02-29")).toBe(false);
    expect(dataValida("2028-04-31")).toBe(false);
  });
});

describe("PDF de contrato", () => {
  it("aceita a assinatura PDF e rejeita conteúdo disfarçado", async () => {
    expect(
      await validarPdf(new File(["%PDF-1.4\n"], "contrato.pdf")),
    ).toBeNull();
    const falso = new File(["<html>arquivo</html>"], "contrato.pdf", {
      type: "application/pdf",
    });
    expect(await validarPdf(falso)).toMatch(/assinatura PDF/);
  });

  it("rejeita arquivo maior que o limite antes de ler a assinatura", async () => {
    const arquivo = new File([new Uint8Array(limitePdf + 1)], "grande.pdf");
    expect(await validarPdf(arquivo)).toMatch(/10 MB/);
  });

  it("prepara o nome do download sem partes de caminho", () => {
    expect(nomeArquivoPdf("contratos/assinatura\n.PDF")).toBe(
      "contratos_assinatura_.pdf",
    );
  });
});

describe("modelo de contrato", () => {
  it("interpreta formatação permitida sem transportar atributos HTML", () => {
    expect(
      interpretarModelo(
        '<p onclick="acao()"><strong>{{ cliente.cnpj }}</strong><br />Cláusula</p>',
      ),
    ).toEqual([
      {
        tipo: "tag",
        nome: "p",
        filhos: [
          {
            tipo: "tag",
            nome: "strong",
            filhos: [{ tipo: "campo", valor: "cliente.cnpj" }],
          },
          { tipo: "tag", nome: "br", filhos: [] },
          { tipo: "texto", valor: "Cláusula" },
        ],
      },
    ]);
  });

  it("rejeita tags executáveis, variáveis internas e tags sem fechamento", () => {
    expect(() => interpretarModelo("<script>acao()</script>")).toThrow(
      /tags de formatação/,
    );
    expect(() => interpretarModelo("{{ financeiro.observacoes }}")).toThrow(
      /Variável não disponível/,
    );
    expect(() => interpretarModelo("<strong>Texto")).toThrow(
      /Feche todas as tags/,
    );
  });
});
