"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import {
  lerPreCadastros,
  LIMITE_CLIENTES_JSON,
} from "@/lib/clientes-importacao";

export type ResultadoPreCadastro =
  { erro: string } | { resumo: { inseridos: number; existentes: number } };

export async function importarPreCadastros(
  _: ResultadoPreCadastro | null,
  form: FormData,
): Promise<ResultadoPreCadastro> {
  const { supabase } = await requireAdmin();
  const arquivo = form.get("arquivo");
  if (
    !(arquivo instanceof File) ||
    !arquivo.size ||
    arquivo.size > LIMITE_CLIENTES_JSON ||
    !arquivo.name.toLowerCase().endsWith(".json")
  )
    return { erro: "Envie a lista de clientes em JSON, com até 300 kB." };
  let registros;
  try {
    registros = lerPreCadastros(await arquivo.text());
  } catch (erro) {
    return {
      erro: erro instanceof Error ? erro.message : "Confira o arquivo.",
    };
  }
  const { data, error } = await supabase.rpc("erp_pre_cadastrar_clientes", {
    p_registros: registros,
  });
  if (error || !data)
    return {
      erro: "Não foi possível importar os pré-cadastros. Confira o acesso e tente novamente.",
    };
  revalidatePath("/clientes");
  revalidatePath("/ipam/importar");
  return { resumo: data };
}
