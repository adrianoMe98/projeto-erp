"use server";

import { revalidatePath } from "next/cache";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { competenciaMensal } from "@/lib/cobrancas";

export type EstadoGeracao = { erro?: string; gerados?: number };

export async function gerarMensalidades(
  _: EstadoGeracao,
  form: FormData,
): Promise<EstadoGeracao> {
  const { supabase } = await requireAccess(true);
  const mes = competenciaMensal(form.get("mes"));
  const cliente = form.get("cliente");
  if (!mes || (cliente && !isUuid(cliente)))
    return { erro: "Confira a competência e a empresa." };
  const { data, error } = await supabase.rpc("financeiro_gerar_recorrencias", {
    p_mes: mes,
    p_cliente: isUuid(cliente) ? cliente : undefined,
  });
  if (error) return { erro: "Não foi possível gerar as mensalidades." };
  revalidatePath("/financeiro/cobrancas");
  return { gerados: data };
}
