import type { FormaPagamento, StatusPagamento } from "./financeiro.types";

export const formasPagamento: Record<FormaPagamento, string> = {
  PIX: "Pix",
  BOL: "Boleto bancário",
  TRA: "Transferência (TED/DOC)",
};
export const estadosPagamento: Record<StatusPagamento, string> = {
  A: "Aberto / pendente",
  T: "Atrasado",
  P: "Pago",
};
export const limitePdf = 10 * 1024 * 1024;
export const bucketContratos = "contratos-assinados";

export function isFormaPagamento(value: string): value is FormaPagamento {
  return Object.hasOwn(formasPagamento, value);
}

export function isStatusPagamento(value: string): value is StatusPagamento {
  return Object.hasOwn(estadosPagamento, value);
}

export function decimalMonetario(value: string) {
  const input = value.trim();
  const br = /^\d+(?:\.\d{3})*,\d{1,2}$/.test(input);
  const decimal = br ? input.replaceAll(".", "").replace(",", ".") : input;
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(decimal)) return null;
  const [inteiro, centavos = ""] = decimal.split(".");
  const fracao = centavos.padEnd(2, "0");
  if (BigInt(inteiro) === 0n && fracao === "00") return null;
  return BigInt(inteiro).toString() + "." + fracao;
}

export function dataValida(value: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export function dataRecife() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Recife",
  }).format(new Date());
}

export function dataBrasileira(value: string) {
  return value.split("-").reverse().join("/");
}

const moeda = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
export function reais(value: number) {
  return moeda.format(value);
}

export async function validarPdf(arquivo: File) {
  if (arquivo.size > limitePdf) return "O PDF deve ter no máximo 10 MB.";
  if ((await arquivo.slice(0, 5).text()) !== "%PDF-")
    return "O arquivo deve ter uma assinatura PDF válida.";
  return null;
}

export function nomeArquivoPdf(nome: string) {
  const base = nome
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f/\\]/g, "_")
    .replace(/\.pdf$/i, "")
    .trim();
  return (
    (Array.from(base).slice(0, 190).join("") || "contrato-assinado") + ".pdf"
  );
}
