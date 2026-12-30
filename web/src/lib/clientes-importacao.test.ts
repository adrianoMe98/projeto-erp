import { describe, expect, it } from "vitest";
import { lerPreCadastros } from "./clientes-importacao";

describe("pré-cadastro de clientes", () => {
  it("prepara nome e endereço a partir do JSON", () => {
    const arquivo = JSON.stringify([
      { nome_fantasia: " Empresa A ", endereco: " Endereço de teste " },
    ]);
    expect(lerPreCadastros(arquivo)).toEqual([
      { nome_fantasia: "Empresa A", endereco: "Endereço de teste" },
    ]);
  });

  it("recusa nomes repetidos e arquivos sem o formato esperado", () => {
    expect(() => lerPreCadastros("[{}]")).toThrow(/cadastro 1/);
    expect(() =>
      lerPreCadastros(
        JSON.stringify([
          { nome_fantasia: "Operadora", endereco: "" },
          { nome_fantasia: " operadora", endereco: "" },
        ]),
      ),
    ).toThrow(/repetido/);
  });
});
