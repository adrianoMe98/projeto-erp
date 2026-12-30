"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import type { ResumoImportacaoIpam } from "@/lib/ipam.types";
import {
  ErroPhpIpam,
  LIMITE_HOSTS,
  LIMITE_XLS,
  lerPhpIpam,
  listarAbasPhpIpam,
} from "@/lib/phpipam";

type Confirmacao = { assinatura: string; resumo: ResumoImportacaoIpam };

export type AbaPhpIpam = ReturnType<typeof listarAbasPhpIpam>[number];

async function lerPlanilha(form: FormData) {
  const xls = form.get("planilha");
  if (
    !(xls instanceof File) ||
    xls.size === 0 ||
    xls.size > LIMITE_XLS ||
    !xls.name.toLowerCase().endsWith(".xls")
  )
    throw new ErroPhpIpam(
      "Selecione a planilha .xls do phpIPAM, com até 2 MiB.",
    );
  return xls.arrayBuffer();
}

function erroLeitura(error: unknown) {
  return {
    erro:
      error instanceof ErroPhpIpam
        ? error.message
        : "Não foi possível ler os arquivos da importação.",
  };
}

export async function identificarAbasPhpIpam(form: FormData) {
  await requireAdmin();
  try {
    const abas = listarAbasPhpIpam(await lerPlanilha(form));
    if (!abas.length)
      throw new ErroPhpIpam(
        "A planilha não contém abas com blocos do phpIPAM.",
      );
    return { abas };
  } catch (error) {
    return erroLeitura(error);
  }
}

export type ResultadoImportacao =
  | { erro: string }
  | {
      confirmacao: Confirmacao;
      concluida: boolean;
      aba: string;
      hostsConciliados: number;
      hostsDeOutrasAbas: number;
      hostsAmbiguos: number;
      foraDosBlocos: number;
      exemplosFora: string[];
      realocados: number;
      duplicadosConciliados: number;
    };

export async function importarPhpIpam(
  form: FormData,
  confirmacao?: Confirmacao,
): Promise<ResultadoImportacao> {
  const { supabase } = await requireAdmin();
  const cliente = form.get("cliente");
  const aba = form.get("aba");
  const hosts = form.get("hosts");
  if (typeof cliente !== "string" || !isUuid(cliente))
    return { erro: "Selecione o cliente que receberá os dados." };
  if (typeof aba === "string" && aba && !/^\d{1,2}$/.test(aba))
    return { erro: "Selecione uma aba da planilha para importar." };
  if (
    hosts instanceof File &&
    (hosts.size > LIMITE_HOSTS ||
      (hosts.size > 0 && !hosts.name.toLowerCase().endsWith(".txt")))
  )
    return { erro: "O arquivo de hosts deve ser .txt, com até 256 KiB." };

  let plano;
  try {
    plano = lerPhpIpam(
      await lerPlanilha(form),
      hosts instanceof File ? await hosts.text() : "",
      typeof aba === "string" && aba ? Number(aba) : undefined,
    );
  } catch (error) {
    return erroLeitura(error);
  }

  const assinatura = createHash("sha256")
    .update(JSON.stringify([cliente, plano.aba, plano.lote]))
    .digest("hex");
  if (confirmacao && confirmacao.assinatura !== assinatura)
    return {
      erro: "O cliente, a aba ou os arquivos mudaram. Gere uma nova prévia.",
    };
  if (confirmacao && plano.foraDosBlocos.length)
    return {
      erro: "O TXT contém endereços sem um bloco correspondente. Revise os arquivos e gere uma nova prévia.",
    };

  const { data, error } = await supabase.rpc("ipam_importar_phpipam", {
    p_cliente: cliente,
    p_lote: plano.lote,
    p_confirmar: Boolean(confirmacao),
    p_esperado: confirmacao?.resumo,
  });
  if (error || !data) {
    if (error?.code === "42501")
      return { erro: "Importação restrita à administração." };
    if (error?.code === "22023") return { erro: error.message };
    if (error?.code === "23514" && !error.message.includes("check constraint"))
      return { erro: error.message };
    if (error?.code === "23503" || error?.code === "23505")
      return {
        erro: "Confira o cliente, os blocos, as VLANs e os endereços já cadastrados.",
      };
    return {
      erro: "Não foi possível validar ou gravar o lote. Confira a configuração do IPAM e tente novamente.",
    };
  }

  if (confirmacao) revalidatePath("/ipam");
  return {
    confirmacao: { assinatura, resumo: data },
    concluida: Boolean(confirmacao),
    aba: plano.aba,
    hostsConciliados: plano.hostsConciliados,
    hostsDeOutrasAbas: plano.hostsDeOutrasAbas,
    hostsAmbiguos: plano.hostsAmbiguos,
    foraDosBlocos: plano.foraDosBlocos.length,
    exemplosFora: plano.foraDosBlocos.slice(0, 12),
    realocados: plano.realocados,
    duplicadosConciliados: plano.duplicadosConciliados,
  };
}
