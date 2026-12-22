import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { chaveParaLembrete } from "./cobrancas";

export function pixDoServidor() {
  return process.env.ERP_PIX_CHAVE_RECEBIMENTO?.trim();
}

export async function chaveRecebimento(db: SupabaseClient<Database>) {
  const chave = pixDoServidor();
  if (chave) return chaveParaLembrete(chave);
  const { data, error } = await db.rpc("financeiro_chave_pix");
  if (error)
    throw new Error("Não foi possível consultar a chave de recebimento.");
  return chaveParaLembrete(data);
}

export function configuracaoTelegram() {
  const token = process.env.ERP_TELEGRAM_BOT_TOKEN?.trim();
  const key = process.env.ERP_TELEGRAM_SERVICE_KEY?.trim();
  if (
    process.env.ERP_TELEGRAM_ATIVO !== "1" ||
    !key ||
    !token ||
    !/^\d+:[\w-]+$/.test(token)
  )
    return null;
  return { token, key };
}
