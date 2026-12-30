import "server-only";

import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";

export async function acessoFinanceiro(cliente: string, equipe = false) {
  const acesso = await requireAccess(equipe);
  if (!isUuid(cliente)) notFound();
  const { data, error } = await acesso.supabase
    .from("clientes")
    .select("id,nome_fantasia,contato_principal")
    .eq("id", cliente)
    .maybeSingle();
  if (error) throw new Error("Não foi possível consultar a empresa.");
  if (!data) notFound();
  return { ...acesso, empresa: data };
}
