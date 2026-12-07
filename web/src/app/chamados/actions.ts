"use server";

import { isIP } from "node:net";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import {
  isStatusChamado,
  isUuid,
  parseApontamento,
  parseChamado,
  tiposEquipamento,
} from "@/lib/chamados";
import type { FormState } from "@/lib/clientes";
import type { TipoEquipamento } from "@/lib/database.types";

function campos(form: FormData, ...nomes: string[]) {
  return Object.fromEntries(
    nomes.map((nome) => {
      const valor = form.get(nome);
      return [nome, typeof valor === "string" ? valor : ""];
    }),
  );
}

function voltarAoChamado(id: string): never {
  const destino = "/chamados/" + id;
  revalidatePath("/chamados");
  revalidatePath(destino);
  redirect(destino);
}

export async function salvarChamado(
  id: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase, perfil } = await requireAccess(id !== null);
  const values = campos(
    form,
    "titulo",
    "descricao",
    "cliente_id",
    "status",
    "equipamento_id",
  );
  let dados;
  try {
    dados = parseChamado(form);
  } catch (error) {
    return { error: (error as Error).message, values };
  }

  if (id === null) {
    const cliente_id =
      perfil.papel === "cliente" ? perfil.cliente_id : values.cliente_id;
    if (!isUuid(cliente_id)) return { error: "Selecione um cliente.", values };
    const { data, error } = await supabase
      .from("chamados")
      .insert({ ...dados, cliente_id })
      .select("id")
      .single();
    if (error)
      return {
        error:
          "Não foi possível abrir o chamado. Confira os dados e seu acesso.",
        values,
      };
    voltarAoChamado(data.id);
  }

  const { status, equipamento_id } = values;
  if (
    !isUuid(id) ||
    !isStatusChamado(status) ||
    (equipamento_id && !isUuid(equipamento_id))
  )
    return { error: "Confira o estado e o equipamento do chamado.", values };
  const { data, error } = await supabase
    .from("chamados")
    .update({ ...dados, status, equipamento_id: equipamento_id || null })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error?.code === "23503")
    return {
      error: "Selecione um equipamento do mesmo cliente do chamado.",
      values,
    };
  if (error || !data)
    return { error: "Não foi possível salvar o chamado.", values };
  voltarAoChamado(data.id);
}

export async function registrarHoras(
  id: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAccess(true);
  if (!isUuid(id)) return { error: "Chamado inválido." };
  const values = campos(form, "descricao_atividade", "tempo_gasto");
  let dados;
  try {
    dados = parseApontamento(form);
  } catch (error) {
    return { error: (error as Error).message, values };
  }
  const { error } = await supabase
    .from("apontamentos")
    .insert({ ...dados, chamado_id: id });
  if (error)
    return {
      error: "Não foi possível registrar o tempo neste chamado.",
      values,
    };
  voltarAoChamado(id);
}

export async function cadastrarEquipamento(
  id: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAccess(true);
  if (!isUuid(id)) return { error: "Chamado inválido." };
  const values = campos(form, "nome", "tipo", "ip_gerencia");
  const nome = values.nome.trim();
  const tipo = values.tipo as TipoEquipamento;
  const ip_gerencia = values.ip_gerencia.trim();
  if (
    !nome ||
    Array.from(nome).length > 100 ||
    !Object.hasOwn(tiposEquipamento, tipo)
  )
    return {
      error: "Informe o nome (até 100 caracteres) e o tipo do equipamento.",
      values,
    };
  if (ip_gerencia && !isIP(ip_gerencia))
    return { error: "Informe um endereço IP de gerência válido.", values };

  const { data, error: consultaErro } = await supabase
    .from("chamados")
    .select("cliente_id")
    .eq("id", id)
    .maybeSingle();
  if (consultaErro || !data)
    return { error: "Não foi possível localizar o chamado.", values };
  const { error } = await supabase.from("equipamentos").insert({
    cliente_id: data.cliente_id,
    nome,
    tipo,
    ip_gerencia: ip_gerencia || null,
  });
  if (error)
    return {
      error:
        error.code === "23505"
          ? "Já existe um equipamento com esse nome nesta empresa."
          : "Não foi possível cadastrar o equipamento.",
      values,
    };
  voltarAoChamado(id);
}
