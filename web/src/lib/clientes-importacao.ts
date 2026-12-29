export type ClientePreCadastro = { nome_fantasia: string; endereco: string };
export const LIMITE_CLIENTES_JSON = 300_000;

export function lerPreCadastros(arquivo: string): ClientePreCadastro[] {
  let dados: unknown;
  try {
    dados = JSON.parse(arquivo.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("Selecione um arquivo JSON válido.");
  }
  if (!Array.isArray(dados) || dados.length === 0 || dados.length > 300)
    throw new Error("O arquivo deve conter de 1 a 300 clientes.");
  const vistos = new Set<string>();
  return dados.map((item, indice) => {
    if (
      !item ||
      typeof item !== "object" ||
      typeof item.nome_fantasia !== "string" ||
      typeof item.endereco !== "string"
    )
      throw new Error(`Confira o nome e o endereço no cadastro ${indice + 1}.`);
    const nome_fantasia = item.nome_fantasia.trim();
    const endereco = item.endereco.trim();
    if (!nome_fantasia || nome_fantasia.length > 150 || endereco.length > 250)
      throw new Error(
        `Nome ou endereço fora do limite no cadastro ${indice + 1}.`,
      );
    const chave = nome_fantasia.toLowerCase();
    if (vistos.has(chave))
      throw new Error(`Nome de cliente repetido no cadastro ${indice + 1}.`);
    vistos.add(chave);
    return { nome_fantasia, endereco };
  });
}
