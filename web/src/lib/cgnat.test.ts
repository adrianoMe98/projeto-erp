import { createHash } from "node:crypto";
import {
  PDFArray,
  PDFDocument,
  PDFRawStream,
  PageSizes,
  decodePDFRawStream,
} from "pdf-lib";
import { describe, expect, it } from "vitest";
import { destinosCgnat } from "./cgnat";
import { gerarPdfCgnat } from "./cgnat-pdf";
import { renderizarScriptCgnat } from "./cgnat-scripts";
import type { DestinoCgnat, GeracaoCgnat } from "./cgnat.types";

const geracao: GeracaoCgnat = {
  id: "b3999513-f4a3-42dc-b205-1c0e8cbc0704",
  plano_id: "6fd4ecaf-048c-42ce-8db5-64eba020207a",
  cliente_id: "3a7ee234-4828-4b0a-8cf9-9202f6af412c",
  plano_nome: "Borda 🛰\neco",
  cliente_nome: "Operação de teste",
  destino: "routeros7",
  formato: 1,
  disponivel_cliente: false,
  criado_por: null,
  created_at: "2026-12-08T12:00:00Z",
  dados: {
    rede_privada: "100.64.0.0/29",
    rede_publica: "198.51.100.10/32",
    porta_inicial: 1024,
    porta_final: 65535,
    portas_por_assinante: 1024,
    interface_saida: "sfp1",
    incluir_icmp: true,
    assinantes: 1,
  },
  mapeamentos: [
    {
      ip_privado: "100.64.0.1",
      ip_publico: "198.51.100.10",
      porta_inicial: 1024,
      porta_final: 2047,
    },
  ],
};

describe("artefatos CGNAT", () => {
  it.each(Object.keys(destinosCgnat) as DestinoCgnat[])(
    "renderiza %s com o mesmo IP e intervalo para TCP e UDP",
    (destino) => {
      const script = renderizarScriptCgnat({ ...geracao, destino });
      const linhas = script.split("\n");
      for (const protocolo of ["tcp", "udp"]) {
        const regra = linhas.find(
          (linha) => linha.includes(protocolo) && linha.includes("100.64.0.1"),
        );
        expect(regra).toContain("198.51.100.10");
        expect(regra).toContain("1024-2047");
      }
      expect(linhas.find((linha) => linha.includes("icmp"))).not.toContain(
        "1024-2047",
      );
      expect(script).toContain("sfp1");
      expect(linhas.some((linha) => linha.startsWith("eco"))).toBe(false);
    },
  );

  it("omite ICMP quando o plano não o inclui", () => {
    const script = renderizarScriptCgnat({
      ...geracao,
      dados: { ...geracao.dados, incluir_icmp: false },
    });
    expect(script).not.toContain("protocol=icmp");
  });

  it("preserva as faixas do script e seu SHA-256 no PDF paginado", async () => {
    const mapeamentos = Array.from(
      { length: 47 },
      () => geracao.mapeamentos[0],
    );
    const lote = {
      ...geracao,
      mapeamentos,
      dados: { ...geracao.dados, assinantes: 47 },
    };
    const pdf = await PDFDocument.load(await gerarPdfCgnat(lote));
    const paginas = pdf.getPages();
    expect(paginas).toHaveLength(2);
    expect(Object.values(paginas[0].getSize())).toEqual(PageSizes.A4);
    const checksum = createHash("sha256")
      .update(renderizarScriptCgnat(lote))
      .digest("hex");
    for (const pagina of paginas) {
      const streams = pagina.node.Contents() as PDFArray;
      const secoes = streams.asArray().map((ref) => {
        const stream = pdf.context.lookup(ref);
        if (!(stream instanceof PDFRawStream))
          throw new Error("Esperado um stream no PDF.");
        return Buffer.from(decodePDFRawStream(stream).decode()).toString(
          "ascii",
        );
      });
      const texto = secoes.join("\n");
      for (const valor of [
        "100.64.0.1",
        "198.51.100.10",
        "1024",
        "2047",
        "SHA-256: " + checksum,
      ]) {
        expect(texto).toContain(
          Buffer.from(valor, "ascii").toString("hex").toUpperCase(),
        );
      }
    }
  });
});
