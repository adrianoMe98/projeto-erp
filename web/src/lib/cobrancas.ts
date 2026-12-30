import { dataBrasileira, dataValida, reais } from "./financeiro";
import type { EstadoCarteira, Pagamento } from "./financeiro.types";

export const estadosCarteira = {
  a_vencer: "A vencer",
  vence_hoje: "Vence hoje",
  atrasado: "Em atraso",
  pago: "Pago",
} satisfies Record<EstadoCarteira, string>;

export function competenciaMensal(valor: unknown) {
  if (typeof valor !== "string" || !dataValida(valor + "-01")) return null;
  return valor + "-01";
}

export function telefoneCobranca(valor: string) {
  const numero = valor.replace(/[ ()-]/g, "");
  return /^\+[1-9][0-9]{9,14}$/.test(numero) ? numero : null;
}

export function estadoDaCobranca(
  pagamento: Pick<Pagamento, "status" | "data_vencimento">,
  hoje: string,
): EstadoCarteira {
  if (pagamento.status === "P") return "pago";
  if (pagamento.data_vencimento < hoje) return "atrasado";
  return pagamento.data_vencimento === hoje ? "vence_hoje" : "a_vencer";
}

export function mensagemCobranca(
  item: {
    nome_fantasia: string;
    referencia: string;
    valor: number;
    data_vencimento: string;
    estado: Exclude<EstadoCarteira, "pago">;
  },
  chavePix?: string,
) {
  const situacao = {
    a_vencer: "está em aberto",
    vence_hoje: "vence hoje",
    atrasado: "está em atraso",
  }[item.estado];
  return [
    `Olá, equipe de ${item.nome_fantasia.replace(/\s+/g, " ")}!`,
    `O pagamento de ${item.referencia.replace(/\s+/g, " ")} ${situacao}.`,
    `Valor de ${reais(item.valor)} com vencimento em ${dataBrasileira(item.data_vencimento)}.`,
    ...(chavePix ? ["Chave Pix", chavePix] : []),
    "Se já pagou, desconsidere este lembrete. Obrigado!",
  ].join("\n");
}

export function chaveParaLembrete(valor: string | null | undefined) {
  const chave = valor?.trim();
  if (!chave || chave.length > 77) return null;
  if (/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(chave))
    return chave.toLowerCase();
  if (/^[a-z\d._%+-]+@[a-z\d.-]+\.[a-z]{2,}$/i.test(chave))
    return chave.toLowerCase();
  return telefoneCobranca(chave);
}

export function linkLembrete(
  canal: "whatsapp" | "telegram",
  telefone: string,
  texto: string,
) {
  const numero = telefoneCobranca(telefone);
  if (!numero) return null;
  const endereco =
    canal === "telegram"
      ? "https://t.me/" + numero
      : "https://wa.me/" + numero.slice(1);
  return endereco + "?text=" + encodeURIComponent(texto);
}
