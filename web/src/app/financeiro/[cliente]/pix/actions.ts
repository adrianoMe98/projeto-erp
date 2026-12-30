"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/chamados";
import { acessoPix } from "./dados";

export type EstadoFormularioPix = { erro?: string; mensagem?: string };

export async function criarPix(
  cliente: string,
  pagamento: string,
  _estado: EstadoFormularioPix,
  form: FormData,
): Promise<EstadoFormularioPix> {
  const { supabase } = await acessoPix(cliente, true);
  const descricao = form.get("descricao");
  if (
    !isUuid(pagamento) ||
    typeof descricao !== "string" ||
    !descricao.trim() ||
    Array.from(descricao.trim()).length > 140
  )
    return { erro: "Informe uma descrição de até 140 caracteres." };
  const { data, error } = await supabase.rpc("pix_criar_cobranca", {
    p_cliente: cliente,
    p_pagamento: pagamento,
    p_descricao: descricao,
  });
  if (error || !data)
    return {
      erro:
        error?.code === "22023"
          ? error.message
          : "Não foi possível criar a simulação.",
    };
  const base = "/financeiro/" + cliente;
  revalidatePath(base);
  redirect(base + "/pix/" + data);
}

export async function simularPix(
  cliente: string,
  id: string,
): Promise<EstadoFormularioPix> {
  const { supabase } = await acessoPix(cliente, true);
  if (!isUuid(id)) return { erro: "Cobrança indisponível." };
  const cobranca = await supabase
    .from("pix_cobrancas")
    .select("id")
    .eq("cliente_id", cliente)
    .eq("id", id)
    .maybeSingle();
  if (cobranca.error || !cobranca.data)
    return { erro: "Cobrança indisponível." };
  const { data, error } = await supabase.rpc("pix_simular_pagamento", {
    p_cobranca: id,
  });
  if (error)
    return {
      erro:
        error.code === "22023"
          ? error.message
          : "Não foi possível confirmar a simulação.",
    };
  const base = "/financeiro/" + cliente;
  revalidatePath(base);
  revalidatePath(base + "/pix/" + id);
  return {
    mensagem: data
      ? "Pagamento simulado confirmado."
      : "Pagamento simulado já confirmado.",
  };
}
