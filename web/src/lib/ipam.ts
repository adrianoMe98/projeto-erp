import type { CelulaIpam, StatusEndereco, StatusSubrede } from "./ipam.types";

export const estadosRede: Record<StatusSubrede, string> = {
  A: "Ativa",
  C: "Contêiner",
  R: "Reservada",
  D: "Desativada",
};
export const estadosEndereco: Record<StatusEndereco, string> = {
  A: "Ativo",
  R: "Reservado",
  D: "Desativado",
};
export const legendaMapa: Record<CelulaIpam["estado"], string> = {
  ...estadosEndereco,
  S: "Sub-rede",
  X: "Rede ou broadcast",
  L: "Livre",
};

export const tiposInventario = {
  equipamentos: "Equipamentos",
  vlans: "VLANs",
  secoes_ipam: "Seções IPAM",
  vrfs: "VRFs",
};
export type TipoInventario = keyof typeof tiposInventario;
export type EstadoFormularioIpam = {
  erro?: string;
  mensagem?: string;
  valores?: Record<string, string>;
  prefixos?: string[];
};

export function isStatusSubrede(value: unknown): value is StatusSubrede {
  return typeof value === "string" && Object.hasOwn(estadosRede, value);
}

export function paginacao(value: unknown) {
  const page = typeof value === "string" ? Number(value) : 1;
  return Number.isSafeInteger(page) && page > 0 && page <= 100000 ? page : 1;
}

export function formatarQuantidade(value: string | number) {
  return BigInt(value).toLocaleString("pt-BR");
}

export function inteiro(value: string, minimo: number, maximo: number) {
  const numero = Number(value);
  return /^\d+$/.test(value) &&
    Number.isInteger(numero) &&
    numero >= minimo &&
    numero <= maximo
    ? numero
    : null;
}
