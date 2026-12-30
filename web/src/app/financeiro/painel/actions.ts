"use server";

import { revalidatePath } from "next/cache";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { dataRecife, dataValida, decimalMonetario } from "@/lib/financeiro";

type Resposta = { erro?: string; sucesso?: string };
const painel = "/financeiro/painel";

export async function cadastrarDespesa(
  _: Resposta,
  form: FormData,
): Promise<Resposta> {
  const { supabase } = await requireAccess(true);
  const cliente = String(form.get("cliente") ?? "");
  const descricao = String(form.get("descricao") ?? "").trim();
  const data = String(form.get("data") ?? "");
  const valor = decimalMonetario(String(form.get("valor") ?? ""));
  if (
    (cliente && !isUuid(cliente)) ||
    descricao.length < 3 ||
    descricao.length > 100 ||
    !valor ||
    !dataValida(data) ||
    data > dataRecife()
  )
    return {
      erro: "Informe descrição, valor positivo e uma data de pagamento até hoje.",
    };
  const { error } = await supabase
    .from("financeiro_despesas")
    .insert({ cliente_id: cliente || null, descricao, data, valor });
  if (error) return { erro: "Não foi possível registrar a despesa." };
  revalidatePath(painel);
  return { sucesso: "Despesa registrada." };
}

export async function cancelarDespesa(
  id: string,
  _: Resposta,
): Promise<Resposta> {
  const { supabase } = await requireAccess(true);
  if (!isUuid(id)) return { erro: "Despesa inválida." };
  const { data, error } = await supabase
    .from("financeiro_despesas")
    .update({ cancelada: true })
    .eq("id", id)
    .eq("cancelada", false)
    .select("id")
    .maybeSingle();
  if (error || !data)
    return { erro: "A despesa já foi cancelada ou está indisponível." };
  revalidatePath(painel);
  return { sucesso: "Despesa cancelada." };
}

export async function reconhecerRenovacao(
  id: string,
  vencimento: string,
  etapa: number,
  _: Resposta,
): Promise<Resposta> {
  const { supabase } = await requireAccess(true);
  if (!isUuid(id) || !dataValida(vencimento) || ![30, 7, 0].includes(etapa))
    return { erro: "Aviso inválido." };
  const { error } = await supabase.rpc("financeiro_confirmar_renovacao", {
    p_id: id,
    p_vencimento: vencimento,
    p_etapa: etapa,
  });
  if (error) return { erro: "Não foi possível registrar a leitura." };
  revalidatePath(painel);
  return { sucesso: "Leitura registrada." };
}
