"use server";

import { revalidatePath } from "next/cache";
import { requireAccess, requireAdmin } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { chaveParaLembrete, competenciaMensal } from "@/lib/cobrancas";
import {
  chaveRecebimento,
  configuracaoTelegram,
  pixDoServidor,
} from "@/lib/lembretes";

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

type Resposta = { erro?: string; sucesso?: string };

export async function salvarChave(
  _: Resposta,
  form: FormData,
): Promise<Resposta> {
  const { supabase } = await requireAdmin();
  if (pixDoServidor()) return { erro: "A chave está definida no servidor." };
  const remover = form.get("acao") === "remover";
  const chave = chaveParaLembrete(String(form.get("chave") ?? ""));
  if (!remover && !chave)
    return {
      erro: "Use uma chave aleatória, e-mail ou telefone com código do país e DDD.",
    };
  if (
    !remover &&
    chave !== chaveParaLembrete(String(form.get("confirmacao") ?? ""))
  )
    return { erro: "A confirmação precisa ser igual à chave Pix." };
  const { error } = await supabase.rpc("financeiro_salvar_pix", {
    p_chave: remover ? "" : chave!,
  });
  if (error) return { erro: "Não foi possível salvar a chave Pix." };
  revalidatePath("/financeiro/cobrancas");
  return {
    sucesso: remover
      ? "Chave removida. Lembretes Pix pausados."
      : "Chave Pix atualizada.",
  };
}

export async function agendarTelegram(
  cliente: string,
  _: Resposta,
  form: FormData,
): Promise<Resposta> {
  const { supabase } = await requireAdmin();
  const avisos = form.get("desvincular") === "sim" ? "0" : form.get("avisos");
  const codigo = String(form.get("codigo") ?? "").trim();
  if (!isUuid(cliente) || (avisos !== "0" && avisos !== "2" && avisos !== "3"))
    return { erro: "Confira a empresa e a frequência." };
  if (avisos !== "0") {
    if (!configuracaoTelegram() || !(await chaveRecebimento(supabase)))
      return {
        erro: "Configure o bot e a chave Pix antes de iniciar os lembretes.",
      };
    if (codigo && !isUuid(codigo))
      return { erro: "Confira o código enviado pelo bot." };
  }
  const { error } = await supabase.rpc("financeiro_agendar_telegram", {
    p_cliente: cliente,
    p_avisos: Number(avisos),
    p_codigo: avisos !== "0" && codigo ? codigo : undefined,
  });
  if (error)
    return {
      erro: "Confira o código, a validade e se a empresa está ativa com recorrência Pix. Cada conversa só pode ter um vínculo.",
    };
  revalidatePath("/financeiro/" + cliente + "/perfil");
  revalidatePath("/financeiro/cobrancas");
  return {
    sucesso:
      avisos === "0"
        ? "Vínculo removido."
        : "Lembretes agendados pelo Telegram.",
  };
}

export async function registrarLembrete(
  pagamento: string,
  _: Resposta,
  form: FormData,
): Promise<Resposta> {
  const { supabase } = await requireAccess(true);
  const canal = form.get("canal");
  if (!isUuid(pagamento) || (canal !== "whatsapp" && canal !== "telegram"))
    return { erro: "Confira o canal do lembrete." };
  const { data, error } = await supabase.rpc("financeiro_registrar_lembrete", {
    p_pagamento: pagamento,
    p_canal: canal,
  });
  if (error) return { erro: "Não foi possível registrar o envio manual." };
  return data
    ? { sucesso: "Envio manual informado no histórico." }
    : {
        erro: "O envio já consta hoje ou o lançamento está indisponível para este canal.",
      };
}
