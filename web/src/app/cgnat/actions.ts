"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { calcularCidr } from "@/lib/cidr";
import { destinosCgnat, isDestinoCgnat } from "@/lib/cgnat";
import { isUuid } from "@/lib/chamados";
import { inteiro } from "@/lib/ipam";
import type { DestinoCgnat, PlanoCgnatInput } from "@/lib/cgnat.types";

export type EstadoCgnat = {
  erro?: string;
  mensagem?: string;
  valores?: Record<string, string>;
};

const errosPlano: Record<string, string> = {
  cgnat_rede_compartilhada:
    "A rede privada deve estar contida em 100.64.0.0/10.",
  cgnat_redes_distintas:
    "As redes privada e pública devem usar faixas diferentes.",
  cgnat_faixa_ordenada: "A porta final deve ser maior ou igual à inicial.",
  cgnat_assinantes_validos:
    "Use até 4.096 assinantes e respeite a quantidade de hosts privados.",
  cgnat_capacidade_suficiente:
    "A rede pública e a faixa de portas não comportam todos os assinantes.",
};

function ler(form: FormData, campo: string) {
  const valor = form.get(campo);
  return typeof valor === "string" ? valor.trim() : "";
}

function cidrIPv4(valor: string) {
  const cidr = calcularCidr(valor.includes("/") ? valor : valor + "/32");
  return cidr?.familia === 4 ? cidr.cidr : null;
}

export async function salvarPlanoCgnat(
  id: string | null,
  _anterior: EstadoCgnat,
  form: FormData,
): Promise<EstadoCgnat> {
  const { supabase } = await requireAccess(true);
  const valores = Object.fromEntries(
    [
      "cliente_id",
      "nome",
      "rede_privada",
      "rede_publica",
      "porta_inicial",
      "porta_final",
      "portas_por_assinante",
      "limite_assinantes",
      "interface_saida",
      "incluir_icmp",
      "ativo",
      "observacoes",
    ].map((campo) => [campo, ler(form, campo)]),
  );
  const erro = (mensagem: string) => ({ erro: mensagem, valores });
  const { cliente_id, nome, interface_saida, observacoes } = valores;
  if (id ? !isUuid(id) : !isUuid(cliente_id))
    return erro("Selecione um cliente válido.");
  if (!nome || Array.from(nome).length > 120)
    return erro("Informe um nome de até 120 caracteres.");
  if (Array.from(observacoes).length > 4000)
    return erro("Use até 4.000 caracteres nas observações.");
  if (!/^[A-Za-z0-9_.:+-]{1,32}$/.test(interface_saida))
    return erro(
      "Use letras, números, _ . : + - na interface de saída, com até 32 caracteres.",
    );

  const rede_privada = cidrIPv4(valores.rede_privada);
  const rede_publica = cidrIPv4(valores.rede_publica);
  if (!rede_privada || !rede_publica)
    return erro("Informe redes IPv4 válidas.");
  const porta_inicial = inteiro(valores.porta_inicial, 1, 65535);
  const porta_final = inteiro(valores.porta_final, 1, 65535);
  const portas_por_assinante = inteiro(valores.portas_por_assinante, 64, 64512);
  const limite_assinantes = inteiro(valores.limite_assinantes, 1, 4096);
  if (
    porta_inicial === null ||
    porta_final === null ||
    portas_por_assinante === null
  )
    return erro(
      "Use portas entre 1 e 65.535 e de 64 a 64.512 portas por assinante.",
    );
  if (valores.limite_assinantes && limite_assinantes === null)
    return erro(
      "Informe um limite de 1 a 4.096 assinantes ou deixe o campo vazio.",
    );

  const plano: PlanoCgnatInput = {
    nome,
    rede_privada,
    rede_publica,
    porta_inicial,
    porta_final,
    portas_por_assinante,
    limite_assinantes,
    interface_saida,
    observacoes,
    incluir_icmp: valores.incluir_icmp === "on",
    ativo: valores.ativo === "on",
  };
  const tabela = supabase.from("cgnat_planos");
  const resultado = await (
    id
      ? tabela.update(plano).eq("id", id)
      : tabela.insert({ ...plano, cliente_id })
  )
    .select("id")
    .maybeSingle();
  if (resultado.error?.code === "23505")
    return erro("Já existe um plano com esse nome para o cliente.");
  if (resultado.error?.code === "23503") return erro("Cliente indisponível.");
  if (resultado.error?.code === "23514") {
    const restricao = /"([^"]+)"\s*$/.exec(resultado.error.message)?.[1];
    if (restricao && errosPlano[restricao]) return erro(errosPlano[restricao]);
  }
  if (resultado.error || !resultado.data)
    return erro("Não foi possível salvar o plano CGNAT.");
  revalidatePath("/cgnat");
  revalidatePath("/cgnat/" + resultado.data.id);
  redirect("/cgnat/" + resultado.data.id);
}

export async function gerarCgnat(
  plano: string,
  _anterior: EstadoCgnat,
  form: FormData,
): Promise<EstadoCgnat> {
  const { supabase } = await requireAccess(true);
  const destino = ler(form, "destino");
  if (!isUuid(plano) || (destino !== "todos" && !isDestinoCgnat(destino)))
    return { erro: "Selecione um destino válido." };
  const destinos =
    destino === "todos"
      ? (Object.keys(destinosCgnat) as DestinoCgnat[])
      : [destino];
  const { data, error } = await supabase.rpc("cgnat_gerar", {
    p_plano: plano,
    p_destinos: destinos,
    p_disponivel: form.get("disponivel_cliente") === "on",
  });
  if (error || !data?.length)
    return { erro: "Não foi possível gerar os arquivos do plano." };
  revalidatePath("/cgnat");
  revalidatePath("/cgnat/" + plano);
  return {
    mensagem:
      data.length === 1
        ? "Configuração gerada."
        : data.length + " configurações geradas.",
  };
}

export async function compartilharRelatorioCgnat(
  id: string,
  disponivel: boolean,
): Promise<EstadoCgnat> {
  const { supabase } = await requireAccess(true);
  if (!isUuid(id)) return { erro: "Relatório indisponível." };
  const { data, error } = await supabase
    .from("cgnat_geracoes")
    .update({ disponivel_cliente: disponivel })
    .eq("id", id)
    .select("plano_id")
    .maybeSingle();
  if (error || !data)
    return { erro: "Não foi possível alterar o acesso ao relatório." };
  revalidatePath("/cgnat");
  revalidatePath("/cgnat/" + data.plano_id);
  return {};
}
