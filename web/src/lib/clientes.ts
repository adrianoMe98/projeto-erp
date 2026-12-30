import type { ClienteInput } from "./database.types";

export type FormState = { error?: string; values?: Record<string, string> };
export function parseCliente(form: FormData): ClienteInput {
  const read = (name: string) => String(form.get(name) ?? "").trim();
  const nome_fantasia = read("nome_fantasia");
  const razao_social = read("razao_social");
  const contato_principal = read("contato_principal");
  const cnpj = read("cnpj")
    .replace(/[.\-\/\s]/g, "")
    .toUpperCase();
  const email = read("email");
  const telefone = read("telefone");
  const endereco = read("endereco");
  const franquia = read("franquia_horas");
  if (!nome_fantasia || nome_fantasia.length > 150)
    throw new Error("Informe um nome de até 150 caracteres.");
  if (!contato_principal || contato_principal.length > 100)
    throw new Error("Informe o contato principal (até 100 caracteres).");
  if (!/^[A-Z0-9]{12}[0-9]{2}$/.test(cnpj))
    throw new Error(
      "Informe um CNPJ com 14 caracteres, terminando em dois dígitos.",
    );
  if (endereco.length > 250)
    throw new Error("Informe um endereço de até 250 caracteres.");
  if (razao_social.length > 150 || telefone.length > 30)
    throw new Error("Razão social ou telefone excede o tamanho permitido.");
  if (
    email.length > 254 ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  )
    throw new Error("Informe um e-mail válido.");
  if (
    form.has("franquia_horas") &&
    (!/^\d+$/.test(franquia) || Number(franquia) > 2147483647)
  )
    throw new Error(
      "Informe uma franquia mensal em horas inteiras, a partir de zero.",
    );
  return {
    nome_fantasia,
    razao_social,
    contato_principal,
    cnpj,
    email,
    telefone,
    ...(form.has("endereco") ? { endereco } : {}),
    ...(franquia ? { franquia_horas: Number(franquia) } : {}),
    ativo: form.get("ativo") === "on",
  };
}

export function formatCnpj(value: string | null) {
  return (
    value?.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5") ?? "—"
  );
}
