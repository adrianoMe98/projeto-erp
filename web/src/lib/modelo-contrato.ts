export const camposContrato = {
  "cliente.nome_fantasia": "Nome fantasia",
  "cliente.razao_social": "Razão social",
  "cliente.cnpj": "CNPJ",
  "cliente.contato_principal": "Representante",
  "cliente.email": "E-mail",
  "cliente.telefone": "Telefone",
  "cliente.endereco": "Endereço da sede",
  "cliente.nacionalidade": "Nacionalidade do representante",
  "cliente.estado_civil": "Estado civil do representante",
  "cliente.rg": "RG do representante",
  "cliente.cpf": "CPF do representante",
  "financeiro.valor_mensalidade": "Valor da mensalidade",
  "financeiro.dia_vencimento": "Dia de vencimento",
  "financeiro.forma_pagamento": "Código da forma de pagamento",
  "financeiro.get_forma_pagamento_display": "Forma de pagamento por extenso",
  "contrato.data_inicio": "Data de início",
  "contrato.data_vencimento": "Data de vencimento",
} as const;

const tags = [
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
] as const;
type Tag = (typeof tags)[number];
type Campo = keyof typeof camposContrato;
export type NoModelo =
  | { tipo: "texto"; valor: string }
  | { tipo: "campo"; valor: Campo }
  | { tipo: "tag"; nome: Tag; filhos: NoModelo[] };

export function interpretarModelo(fonte: string): NoModelo[] {
  const documento: NoModelo[] = [];
  const pilha: Extract<NoModelo, { tipo: "tag" }>[] = [];
  const atual = () => pilha.at(-1)?.filhos ?? documento;
  const texto = (valor: string) => {
    if (valor) atual().push({ tipo: "texto", valor });
  };
  let cursor = 0;
  for (const match of fonte.matchAll(/\{\{[^{}]*\}\}|<\/?[a-z][^<>]*>/gi)) {
    const [token] = match;
    texto(fonte.slice(cursor, match.index));
    cursor = match.index + token.length;
    if (token.startsWith("{{")) {
      const campo = token.slice(2, -2).trim() as Campo;
      if (!Object.hasOwn(camposContrato, campo))
        throw new Error("Variável não disponível no modelo: " + campo);
      atual().push({ tipo: "campo", valor: campo });
      continue;
    }

    const marcador = /^<(\/?)([a-z0-9]+)(?:\s[^<>]*)?\/?\s*>$/i.exec(token);
    const tag = marcador?.[2].toLowerCase() as Tag;
    if (!marcador || !tags.includes(tag))
      throw new Error("Use somente as tags de formatação do modelo.");
    if (marcador[1]) {
      if (pilha.pop()?.nome !== tag)
        throw new Error("Confira o fechamento da tag <" + tag + ">.");
    } else {
      const no: Extract<NoModelo, { tipo: "tag" }> = {
        tipo: "tag",
        nome: tag,
        filhos: [],
      };
      atual().push(no);
      if (tag !== "br") {
        if (pilha.length >= 50)
          throw new Error("Simplifique o aninhamento de tags do modelo.");
        pilha.push(no);
      }
    }
  }
  texto(fonte.slice(cursor));
  if (pilha.length) throw new Error("Feche todas as tags do modelo.");
  return documento;
}
