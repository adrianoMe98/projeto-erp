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
    `Olá, equipe de ${item.nome_fantasia}. A cobrança de ${item.referencia} ${situacao}.`,
    `Valor: ${reais(item.valor)}. Vencimento: ${dataBrasileira(item.data_vencimento)}.`,
    ...(chavePix ? [`Chave Pix para pagamento: ${chavePix}`] : []),
  ].join("\n");
}
