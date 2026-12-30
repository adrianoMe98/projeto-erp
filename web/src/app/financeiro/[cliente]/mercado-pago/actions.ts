"use server";

import { revalidatePath } from "next/cache";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import {
  ambienteMercadoPago,
  registrarOrdem,
} from "@/lib/mercado-pago-servidor";

type Resposta = { erro?: string; sucesso?: string };

export async function atualizarPixTeste(
  cliente: string,
  pagamento: string,
  _: Resposta,
): Promise<Resposta> {
  const { supabase } = await requireAccess(true);
  const ambiente = ambienteMercadoPago();
  if (!ambiente || !isUuid(cliente) || !isUuid(pagamento))
    return { erro: "A integração de teste está indisponível." };
  const argumentos = { p_cliente: cliente, p_pagamento: pagamento };
  try {
    const existente = await supabase
      .rpc("financeiro_mp_consultar", argumentos)
      .maybeSingle();
    if (existente.error) throw new Error();
    const ordem = existente.data?.ordem;
    if (ordem) {
      const estado = await registrarOrdem(
        ambiente,
        await ambiente.api.consultar(ordem),
        { ordem },
      );
      if (estado === "divergente" || estado === "ignorada")
        return {
          erro: "A ordem retornada não corresponde ao Pix de teste vinculado.",
        };
    } else {
      const { data, error } = await supabase
        .rpc("financeiro_mp_reservar", argumentos)
        .maybeSingle();
      if (error) throw new Error();
      if (!data)
        return {
          erro: "Use um lançamento Pix em aberto de uma empresa fictícia ativa.",
        };
      if (!data.ordem && Date.now() - Date.parse(data.criada_em) > 15 * 60_000)
        return {
          erro:
            "A janela de reenvio da criação expirou. Confira a ordem no painel de teste com a referência " +
            data.id +
            ".",
        };
      const resultado = data.ordem
        ? await ambiente.api.consultar(data.ordem)
        : await ambiente.api.criar(data.id, Number(data.valor).toFixed(2));
      const estado = await registrarOrdem(ambiente, resultado, {
        ref: data.id,
      });
      if (estado === "divergente" || estado === "ignorada")
        return {
          erro: "A resposta não confirmou uma ordem de teste com o valor e a conta configurados.",
        };
    }
    revalidatePath("/financeiro/cobrancas");
    revalidatePath("/financeiro/" + cliente);
    return { sucesso: "Situação consultada no Mercado Pago." };
  } catch {
    return {
      erro: "Não foi possível consultar o Mercado Pago. Confira as credenciais de teste e tente novamente.",
    };
  }
}
