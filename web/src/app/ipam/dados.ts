import "server-only";

import { notFound } from "next/navigation";
import type { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";

type Banco = Awaited<ReturnType<typeof requireAccess>>["supabase"];

async function todasAsOpcoes<Item>(
  consultar: (
    inicio: number,
    fim: number,
  ) => PromiseLike<{ data: Item[] | null; error: unknown }>,
) {
  const registros: Item[] = [];
  const tamanho = 250;
  for (let inicio = 0; ; inicio += tamanho) {
    const { data, error } = await consultar(inicio, inicio + tamanho - 1);
    if (error || !data)
      throw new Error("Não foi possível carregar as opções do IPAM.");
    registros.push(...data);
    if (data.length < tamanho) return registros;
  }
}

export async function buscarBloco(supabase: Banco, id: string) {
  if (!isUuid(id)) notFound();
  const { data, error } = await supabase
    .from("subredes")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Não foi possível consultar o bloco.");
  if (!data) notFound();
  return data;
}

export async function listarClientes(supabase: Banco) {
  return todasAsOpcoes((inicio, fim) =>
    supabase
      .from("clientes")
      .select("id,nome_fantasia")
      .order("nome_fantasia")
      .order("id")
      .range(inicio, fim),
  );
}

export async function inventarioDoCliente(supabase: Banco, cliente: string) {
  const [secoes, vrfs, equipamentos, vlans] = await Promise.all([
    todasAsOpcoes((inicio, fim) =>
      supabase
        .from("secoes_ipam")
        .select("*")
        .eq("cliente_id", cliente)
        .order("ordem")
        .order("nome")
        .range(inicio, fim),
    ),
    todasAsOpcoes((inicio, fim) =>
      supabase
        .from("vrfs")
        .select("*")
        .eq("cliente_id", cliente)
        .order("nome")
        .range(inicio, fim),
    ),
    todasAsOpcoes((inicio, fim) =>
      supabase
        .from("equipamentos")
        .select("*")
        .eq("cliente_id", cliente)
        .order("nome")
        .range(inicio, fim),
    ),
    todasAsOpcoes((inicio, fim) =>
      supabase
        .from("vlans")
        .select("*")
        .eq("cliente_id", cliente)
        .order("numero")
        .range(inicio, fim),
    ),
  ]);
  return { secoes, vrfs, equipamentos, vlans };
}
