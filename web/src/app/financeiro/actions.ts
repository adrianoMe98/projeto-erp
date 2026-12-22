"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { competenciaMensal, telefoneCobranca } from "@/lib/cobrancas";
import {
  bucketContratos,
  dataValida,
  decimalMonetario,
  isFormaPagamento,
  isStatusPagamento,
  nomeArquivoPdf,
  validarPdf,
} from "@/lib/financeiro";
import { interpretarModelo } from "@/lib/modelo-contrato";
import { clienteDeUpload } from "@/lib/supabase/contratos";
import type { FormState } from "@/lib/clientes";

function campos<Campo extends string>(form: FormData, ...nomes: Campo[]) {
  return Object.fromEntries(
    nomes.map((nome) => {
      const valor = form.get(nome);
      return [nome, typeof valor === "string" ? valor.trim() : ""];
    }),
  ) as Record<Campo, string>;
}

function falha(
  error: { code: string } | null,
  values: Record<string, string>,
  padrao: string,
) {
  const mensagem =
    error?.code === "23505"
      ? "Já existe um lançamento com essa referência para esta empresa."
      : error?.code === "23503"
        ? "Confira se o cliente e o modelo existem."
        : padrao;
  return { error: mensagem, values };
}

function abrirFinanceiro(cliente: string): never {
  revalidatePath("/financeiro/" + cliente);
  redirect("/financeiro/" + cliente);
}

export async function salvarPerfil(
  cliente: string,
  existe: boolean,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAccess(true);
  const values = campos(
    form,
    "valor_mensalidade",
    "dia_vencimento",
    "forma_pagamento",
    "observacoes",
    "recorrencia_inicio",
    "whatsapp_cobranca",
    "telegram_cobranca",
  );
  const valor_mensalidade = decimalMonetario(values.valor_mensalidade);
  const dia_vencimento = Number(values.dia_vencimento);
  const forma_pagamento = values.forma_pagamento;
  if (!isUuid(cliente) || !valor_mensalidade)
    return {
      values,
      error: "Informe uma mensalidade entre R$ 0,01 e R$ 99.999.999,99.",
    };
  if (
    !/^\d{1,2}$/.test(values.dia_vencimento) ||
    dia_vencimento < 1 ||
    dia_vencimento > 31 ||
    !isFormaPagamento(forma_pagamento)
  )
    return {
      values,
      error: "Informe um dia de 1 a 31 e uma forma de pagamento válida.",
    };
  const recorrencia_inicio = competenciaMensal(values.recorrencia_inicio);
  const telegram_cobranca = telefoneCobranca(values.telegram_cobranca);
  if (values.telegram_cobranca && !telegram_cobranca)
    return {
      values,
      error:
        "Informe o Telegram com código do país e DDD, como +5585999999999.",
    };
  const whatsapp_cobranca = telefoneCobranca(values.whatsapp_cobranca);
  if (values.recorrencia_inicio && !recorrencia_inicio)
    return { values, error: "Informe uma competência inicial válida." };
  if (values.whatsapp_cobranca && !whatsapp_cobranca)
    return {
      values,
      error:
        "Informe o WhatsApp com código do país e DDD, como +5585999999999.",
    };
  const dados = {
    valor_mensalidade,
    dia_vencimento,
    forma_pagamento,
    observacoes: values.observacoes,
    recorrencia_inicio,
    whatsapp_cobranca,
    telegram_cobranca,
  };
  const tabela = supabase.from("financeiro_clientes");
  const { data, error } = existe
    ? await tabela
        .update(dados)
        .eq("cliente_id", cliente)
        .select("cliente_id")
        .maybeSingle()
    : await tabela
        .insert({ ...dados, cliente_id: cliente })
        .select("cliente_id")
        .single();
  if (error || !data)
    return {
      values,
      error:
        "Não foi possível salvar o perfil financeiro. Atualize a página e confira os dados.",
    };
  abrirFinanceiro(cliente);
}

export async function salvarRepresentante(
  cliente: string,
  existe: boolean,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAccess(true);
  const values = campos(
    form,
    "endereco",
    "nacionalidade",
    "estado_civil",
    "rg",
    "cpf",
  );
  if (
    !isUuid(cliente) ||
    values.endereco.length > 255 ||
    values.nacionalidade.length > 50 ||
    values.estado_civil.length > 50 ||
    values.rg.length > 20 ||
    values.cpf.length > 18
  )
    return { values, error: "Confira o tamanho dos dados contratuais." };
  const tabela = supabase.from("dados_contratuais");
  const { data, error } = existe
    ? await tabela
        .update(values)
        .eq("cliente_id", cliente)
        .select("cliente_id")
        .maybeSingle()
    : await tabela
        .insert({ ...values, cliente_id: cliente })
        .select("cliente_id")
        .single();
  if (error || !data)
    return { values, error: "Não foi possível salvar os dados contratuais." };
  abrirFinanceiro(cliente);
}

export async function salvarPagamento(
  cliente: string,
  id: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAccess(true);
  const values = campos(
    form,
    "referencia",
    "valor",
    "data_vencimento",
    "data_pagamento",
    "status",
  );
  const { referencia, data_vencimento, data_pagamento, status } = values;
  const valor = decimalMonetario(values.valor);
  if (!isUuid(cliente) || (id && !isUuid(id)))
    return { values, error: "Cadastro inválido." };
  if (
    !referencia ||
    referencia.length > 20 ||
    !valor ||
    !dataValida(data_vencimento)
  )
    return {
      values,
      error: "Confira a referência, o valor e a data de vencimento.",
    };
  if (
    !isStatusPagamento(status) ||
    (status === "P" ? !dataValida(data_pagamento) : data_pagamento !== "")
  )
    return {
      values,
      error:
        "Informe a data de pagamento somente para lançamentos no estado Pago.",
    };
  const dados = {
    referencia,
    valor,
    data_vencimento,
    data_pagamento: data_pagamento || null,
    status,
  };
  const tabela = supabase.from("pagamentos");
  const { data, error } = id
    ? await tabela
        .update(dados)
        .eq("id", id)
        .eq("cliente_id", cliente)
        .select("id")
        .maybeSingle()
    : await tabela
        .insert({ ...dados, cliente_id: cliente })
        .select("id")
        .single();
  if (error || !data)
    return falha(error, values, "Não foi possível salvar o lançamento.");
  abrirFinanceiro(cliente);
}

export async function salvarModelo(
  id: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAccess(true);
  const values = campos(form, "nome", "texto_base");
  if (
    (id && !isUuid(id)) ||
    !values.nome ||
    values.nome.length > 150 ||
    !values.texto_base
  )
    return {
      values,
      error: "Informe um nome de até 150 caracteres e o texto do modelo.",
    };
  try {
    interpretarModelo(values.texto_base);
  } catch (error) {
    return {
      values,
      error:
        error instanceof Error ? error.message : "Confira o texto do modelo.",
    };
  }
  const tabela = supabase.from("modelos_contrato");
  const { data, error } = id
    ? await tabela.update(values).eq("id", id).select("id").maybeSingle()
    : await tabela.insert(values).select("id").single();
  if (error || !data)
    return { values, error: "Não foi possível salvar o modelo." };
  revalidatePath("/financeiro", "layout");
  redirect("/financeiro/modelos");
}

export async function salvarContrato(
  cliente: string,
  id: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAccess(true);
  const values = campos(
    form,
    "modelo_id",
    "data_inicio",
    "data_vencimento",
    "ativo",
  );
  const { modelo_id, data_inicio, data_vencimento } = values;
  if (
    !isUuid(cliente) ||
    (id && !isUuid(id)) ||
    (modelo_id && !isUuid(modelo_id))
  )
    return { values, error: "Confira os vínculos do contrato." };
  if (
    !dataValida(data_inicio) ||
    (data_vencimento &&
      (!dataValida(data_vencimento) || data_vencimento < data_inicio))
  )
    return {
      values,
      error:
        "Informe uma vigência válida, com vencimento a partir da data de início.",
    };
  const dados = {
    modelo_id: modelo_id || null,
    data_inicio,
    data_vencimento: data_vencimento || null,
    ativo: values.ativo === "on",
  };
  const tabela = supabase.from("contratos");
  const { data, error } = id
    ? await tabela
        .update(dados)
        .eq("id", id)
        .eq("cliente_id", cliente)
        .select("id")
        .maybeSingle()
    : await tabela
        .insert({ ...dados, cliente_id: cliente })
        .select("id")
        .single();
  if (error || !data)
    return falha(error, values, "Não foi possível salvar o contrato.");
  revalidatePath("/financeiro/" + cliente);
  redirect(
    "/financeiro/" + cliente + "/contrato?editar=" + data.id + "&salvo=1",
  );
}

export async function anexarContrato(
  cliente: string,
  id: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const { supabase } = await requireAccess(true);
  if (!isUuid(cliente) || !isUuid(id)) return { error: "Contrato inválido." };
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File) || !arquivo.size)
    return { error: "Selecione um PDF para anexar." };
  const erroPdf = await validarPdf(arquivo);
  if (erroPdf) return { error: erroPdf };
  const { data: contrato, error } = await supabase
    .from("contratos")
    .select("arquivo_pdf")
    .eq("id", id)
    .eq("cliente_id", cliente)
    .maybeSingle();
  if (error || !contrato) return { error: "Contrato indisponível." };

  const admin = clienteDeUpload();
  if (!admin)
    return {
      error:
        "O armazenamento de contratos ainda não está configurado no servidor.",
    };
  const caminho = cliente + "/" + id + "/" + randomUUID() + ".pdf";
  const bucket = admin.storage.from(bucketContratos);
  const enviado = await bucket.upload(caminho, await arquivo.arrayBuffer(), {
    contentType: "application/pdf",
  });
  if (enviado.error)
    return { error: "O Storage não recebeu o PDF. Tente novamente." };

  const alterar = admin
    .from("contratos")
    .update({
      arquivo_pdf: caminho,
      arquivo_nome: nomeArquivoPdf(arquivo.name),
    })
    .eq("id", id)
    .eq("cliente_id", cliente);
  const anterior = contrato.arquivo_pdf;
  const gravado = await (
    anterior
      ? alterar.eq("arquivo_pdf", anterior)
      : alterar.is("arquivo_pdf", null)
  )
    .select("id")
    .maybeSingle();
  if (gravado.error) {
    // Releia após uma falha ambígua, pois a atualização pode ter sido confirmada.
    const atual = await admin
      .from("contratos")
      .select("arquivo_pdf")
      .eq("id", id)
      .eq("cliente_id", cliente)
      .maybeSingle();
    if (atual.error)
      return {
        error:
          "Não foi possível confirmar o anexo. Atualize a página e confira o contrato.",
      };
    if (atual.data?.arquivo_pdf !== caminho) {
      await bucket.remove([caminho]);
      return { error: "Não foi possível vincular o PDF ao contrato." };
    }
  } else if (!gravado.data) {
    await bucket.remove([caminho]);
    return {
      error:
        "O contrato recebeu outro anexo durante o envio. Atualize a página antes de substituir.",
    };
  }
  revalidatePath("/financeiro/" + cliente);
  redirect("/financeiro/" + cliente + "/contrato?editar=" + id + "&anexo=1");
}
