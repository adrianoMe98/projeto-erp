import type { Papel } from "./database.types";

export const papeisErp = {
  admin: "Administrador",
  operador: "Operador",
  cliente: "Cliente",
} satisfies Record<Papel, string>;

export function papelErp(valor: unknown): valor is Papel {
  return typeof valor === "string" && Object.hasOwn(papeisErp, valor);
}

export function emailErp(valor: unknown) {
  if (typeof valor !== "string") return null;
  const email = valor.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email
    : null;
}

export function tipoLinkSenha(tipo: unknown): tipo is "recovery" | "invite" {
  return tipo === "recovery" || tipo === "invite";
}

export function tokenLinkSenha(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{20,256}$/.test(token);
}
