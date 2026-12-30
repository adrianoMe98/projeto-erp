import { createHash } from "node:crypto";
import { PDFDocument, PageSizes, StandardFonts, rgb } from "pdf-lib";
import { destinosCgnat } from "./cgnat";
import { renderizarScriptCgnat } from "./cgnat-scripts";
import type { GeracaoCgnat } from "./cgnat.types";
import { formatoDataHora } from "./chamados";

export async function gerarPdfCgnat(geracao: GeracaoCgnat) {
  const documento = await PDFDocument.create();
  documento.setTitle("Relatório CGNAT - " + geracao.plano_nome);
  const fonte = await documento.embedFont(StandardFonts.Helvetica);
  const negrito = await documento.embedFont(StandardFonts.HelveticaBold);
  const mono = await documento.embedFont(StandardFonts.Courier);
  const caracteres = new Set(fonte.getCharacterSet());
  const textoPdf = (texto: string) =>
    Array.from(texto.normalize("NFC"), (letra) =>
      caracteres.has(letra.codePointAt(0) ?? 0) ? letra : " ",
    ).join("");
  const { dados, mapeamentos } = geracao;
  const checksum = createHash("sha256")
    .update(renderizarScriptCgnat(geracao))
    .digest("hex");
  const linhasPorPagina = 46;
  const totalPaginas = Math.ceil(mapeamentos.length / linhasPorPagina);
  const tinta = rgb(0.06, 0.09, 0.16);
  const secundario = rgb(0.29, 0.34, 0.42);
  const destaque = rgb(0.16, 0.28, 0.68);
  const [largura, altura] = PageSizes.A4;
  const margem = 42;
  const colunas = [42, 183, 330, 446];

  for (let indice = 0; indice < totalPaginas; indice++) {
    const pagina = documento.addPage(PageSizes.A4);
    const escrever = (
      texto: string,
      x: number,
      y: number,
      tamanho = 10,
      tipo = fonte,
      cor = tinta,
    ) => {
      pagina.drawText(textoPdf(texto), {
        x,
        y,
        size: tamanho,
        font: tipo,
        color: cor,
      });
    };
    const cabecalho = (
      texto: string,
      y: number,
      tamanho = 11,
      tipo = negrito,
    ) => {
      const seguro = textoPdf(texto);
      const larguraTexto = tipo.widthOfTextAtSize(seguro, tamanho);
      escrever(
        seguro,
        margem,
        y,
        larguraTexto > largura - 2 * margem
          ? (tamanho * (largura - 2 * margem)) / larguraTexto
          : tamanho,
        tipo,
      );
    };
    escrever(
      "Relatório de alocação CGNAT",
      margem,
      altura - 50,
      20,
      negrito,
      destaque,
    );
    cabecalho(geracao.cliente_nome + " · " + geracao.plano_nome, altura - 73);
    escrever(
      destinosCgnat[geracao.destino] +
        " · " +
        formatoDataHora(geracao.created_at),
      margem,
      altura - 93,
    );
    escrever(
      "Privada: " + dados.rede_privada + "    Pública: " + dados.rede_publica,
      margem,
      altura - 113,
      10,
      mono,
    );
    escrever(
      dados.assinantes +
        " assinantes · " +
        dados.portas_por_assinante +
        " portas por assinante · Interface " +
        dados.interface_saida,
      margem,
      altura - 131,
    );

    const topo = altura - 161;
    pagina.drawRectangle({
      x: margem - 6,
      y: topo - 5,
      width: largura - 2 * (margem - 6),
      height: 18,
      color: destaque,
    });
    ["IP interno", "IP público", "Porta inicial", "Porta final"].forEach(
      (texto, coluna) =>
        escrever(texto, colunas[coluna], topo, 10, negrito, rgb(1, 1, 1)),
    );
    const inicio = indice * linhasPorPagina;
    mapeamentos
      .slice(inicio, inicio + linhasPorPagina)
      .forEach((linha, posicao) => {
        const y = topo - 18 - posicao * 12;
        if (posicao % 2 === 0)
          pagina.drawRectangle({
            x: margem - 6,
            y: y - 3,
            width: largura - 2 * (margem - 6),
            height: 12,
            color: rgb(0.95, 0.96, 0.98),
          });
        [
          linha.ip_privado,
          linha.ip_publico,
          linha.porta_inicial,
          linha.porta_final,
        ].forEach((valor, coluna) =>
          escrever(String(valor), colunas[coluna], y, 9, mono),
        );
      });

    escrever("SHA-256: " + checksum, margem, 60, 8, mono, secundario);
    escrever("ERP · Relatório CGNAT", margem, 40, 9, fonte, secundario);
    escrever(
      "Página " + (indice + 1) + "/" + totalPaginas,
      largura - margem - 64,
      40,
      9,
      fonte,
      secundario,
    );
  }
  return documento.save();
}
