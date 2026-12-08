import "server-only";

import { notFound } from "next/navigation";
import { isUuid } from "@/lib/chamados";
import { acessoFinanceiro } from "../../dados";

export async function acessoPix(cliente: string, equipe = false) {
  const acesso = await acessoFinanceiro(cliente, equipe);
  const { data, error } = await acesso.supabase.rpc("pix_simulado_habilitado");
  if (error) throw new Error("Não foi possível consultar o Pix simulado.");
  if (!data) notFound();
  return acesso;
}

type Banco = Awaited<ReturnType<typeof acessoPix>>["supabase"];

export async function lancamentoPix(
  supabase: Banco,
  cliente: string,
  pagamento: string,
) {
  if (!isUuid(pagamento)) notFound();
  const { data, error } = await supabase
    .from("pagamentos")
    .select("id,referencia,valor,status")
    .eq("cliente_id", cliente)
    .eq("id", pagamento)
    .maybeSingle();
  if (error) throw new Error("Não foi possível consultar o lançamento.");
  if (!data) notFound();
  return data;
}

export async function cobrancaPix(cliente: string, id: string) {
  const acesso = await acessoPix(cliente);
  if (!isUuid(id)) notFound();
  const { data, error } = await acesso.supabase
    .from("pix_cobrancas")
    .select("*")
    .eq("cliente_id", cliente)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Não foi possível consultar a cobrança.");
  if (!data) notFound();
  return { ...acesso, cobranca: data };
}
