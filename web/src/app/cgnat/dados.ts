import "server-only";

import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";

type Banco = Awaited<ReturnType<typeof requireAccess>>["supabase"];
export const tamanhoPaginaCgnat = 25;

export async function buscarPlanoCgnat(id: string) {
  const acesso = await requireAccess(true);
  if (!isUuid(id)) notFound();
  const { data, error } = await acesso.supabase
    .from("cgnat_planos")
    .select("*,clientes(nome_fantasia)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Não foi possível consultar o plano CGNAT.");
  if (!data) notFound();
  return { ...acesso, plano: data };
}

export async function buscarGeracoesCgnat(
  supabase: Banco,
  pagina: number,
  plano?: string,
) {
  let busca = supabase
    .from("cgnat_geracoes")
    .select(
      "id,plano_nome,cliente_nome,destino,disponivel_cliente,created_at",
      { count: "exact" },
    );
  if (plano) busca = busca.eq("plano_id", plano);
  const { data, count, error } = await busca
    .order("created_at", { ascending: false })
    .order("id")
    .range((pagina - 1) * tamanhoPaginaCgnat, pagina * tamanhoPaginaCgnat - 1);
  if (error)
    throw new Error("Não foi possível consultar as gerações do CGNAT.");
  return { geracoes: data, total: count ?? 0 };
}
