import { describe, expect, it } from "vitest";
import { utils, write } from "xlsx";
import { lerPhpIpam, planejarPhpIpam } from "./phpipam";

const colunas = [
  "endere&ccedil;o ip",
  "estado do ip",
  "descri&ccedil;&atilde;o",
  "hostname",
  "mac",
  "dono",
  "dispositivo",
  "porta",
  "notas",
];

describe("importação do phpIPAM", () => {
  it("lê XLS histórico, mantém VLAN e concilia o TXT sem duplicar IPs", () => {
    const livro = utils.book_new();
    const planilha = utils.aoa_to_sheet([
      ["2001:db8::/64 - Laborat&oacute;rio"],
      colunas,
      ["2001:db8::2", "Reserved", "", "", "02:00:00:00:00:02"],
      [],
      ["2001:db8::/126 - PTP (vlan: 120 - Teste)"],
      colunas,
      ["Nenhum hosts"],
    ]);
    utils.book_append_sheet(livro, planilha, "Exemplo");
    const arquivo: ArrayBuffer = write(livro, {
      type: "array",
      bookType: "biff8",
    });
    const resultado = lerPhpIpam(
      arquivo,
      "2001:db8::2 enlace.example.test\n2001:db8::3 segundo.example.test\n",
    );

    expect(resultado.lote.blocos).toHaveLength(2);
    expect(resultado.lote.vlans).toEqual([{ numero: 120, nome: "Teste" }]);
    expect(resultado.hostsConciliados).toBe(1);
    expect(resultado.realocados).toBe(1);
    expect(resultado.lote.enderecos).toHaveLength(2);
    expect(resultado.lote.enderecos[0]).toMatchObject({
      prefixo: "2001:db8::/126",
      hostname: "enlace.example.test",
      mac: "02:00:00:00:00:02",
      estado: "R",
    });
  });

  it("informa endereços do TXT sem bloco e mantém o nome informado no XLS", () => {
    const resultado = planejarPhpIpam(
      [
        [
          ["192.0.2.0/24 - Teste"],
          colunas,
          ["192.0.2.8", "", "", "planilha.example.test"],
        ],
      ],
      "192.0.2.8 alias.example.test\n198.51.100.2 sem-bloco.example.test",
    );

    expect(resultado.foraDosBlocos).toEqual(["198.51.100.2"]);
    expect(resultado.lote.enderecos[0]).toMatchObject({
      hostname: "planilha.example.test",
      observacoes: expect.stringContaining("alias.example.test"),
    });
  });

  it("consolida endereços idênticos e rejeita dados divergentes", () => {
    const pai = ["2001:db8::/64 - Pai"];
    const filho = ["2001:db8::/126 - Filho"];
    const host = ["2001:db8::2", "", "", "enlace.example.test"];
    const importacao = planejarPhpIpam([
      [filho, colunas, host, pai, colunas, host],
    ]);
    expect(importacao.duplicadosConciliados).toBe(1);
    expect(importacao.lote.enderecos).toEqual([
      expect.objectContaining({
        prefixo: "2001:db8::/126",
        endereco: "2001:db8::2",
      }),
    ]);
    expect(() =>
      planejarPhpIpam([
        [
          filho,
          colunas,
          host,
          pai,
          colunas,
          ["2001:db8::2", "", "", "outro.example.test"],
        ],
      ]),
    ).toThrow(/cadastros divergentes/);
  });

  it("rejeita prefixos duplicados e endereços IPv4 de broadcast", () => {
    const titulo = ["192.0.2.0/29 - Teste"];
    expect(() => planejarPhpIpam([[titulo, colunas, titulo]])).toThrow(
      /Prefixo repetido/,
    );
    expect(() => planejarPhpIpam([[titulo, colunas, ["192.0.2.7"]]])).toThrow(
      /broadcast/,
    );
  });
});
