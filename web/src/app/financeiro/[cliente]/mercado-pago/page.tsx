import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { acessoFinanceiro } from "../../dados";
import { isUuid } from "@/lib/chamados";
import { reais } from "@/lib/financeiro";
import { ambienteMercadoPago } from "@/lib/mercado-pago-servidor";
import { ConsultarPixTeste, CopiarPixTeste } from "./form";

const estados = {
  reservada: "Aguardando resposta",
  pendente: "Aguardando aprovação de teste",
  paga: "Pagamento de teste confirmado",
  encerrada: "Ordem encerrada pelo provedor",
  revisao: "Confira a divergência no painel de teste",
  expirada: "Prazo do código encerrado",
};

export default async function PixMercadoPago({
  params,
  searchParams,
}: {
  params: Promise<{ cliente: string }>;
  searchParams: Promise<{ pagamento?: string }>;
}) {
  const { cliente } = await params;
  const { supabase, empresa } = await acessoFinanceiro(cliente, true);
  const { pagamento } = await searchParams;
  if (!isUuid(pagamento) || !ambienteMercadoPago()) notFound();
  const [{ data: cadastro }, { data: perfil }, { data: lancamento }, consulta] =
    await Promise.all([
      supabase
        .from("clientes")
        .select("email,ativo")
        .eq("id", cliente)
        .maybeSingle(),
      supabase
        .from("financeiro_clientes")
        .select("forma_pagamento")
        .eq("cliente_id", cliente)
        .maybeSingle(),
      supabase
        .from("pagamentos")
        .select("valor,referencia,status")
        .eq("id", pagamento)
        .eq("cliente_id", cliente)
        .maybeSingle(),
      supabase
        .rpc("financeiro_mp_consultar", {
          p_cliente: cliente,
          p_pagamento: pagamento,
        })
        .maybeSingle(),
    ]);
  if (consulta.error)
    throw new Error("Não foi possível consultar o Pix de teste.");
  if (
    !lancamento ||
    !cadastro?.ativo ||
    !/^[\w.%+-]+@example\.test$/i.test(cadastro.email) ||
    (!consulta.data?.ordem && perfil?.forma_pagamento !== "PIX")
  )
    notFound();
  const pix = consulta.data;
  const imagem =
    pix?.codigo && (await QRCode.toDataURL(pix.codigo, { width: 256 }));
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href={"/financeiro/" + cliente}>← Contratos e financeiro</Link>
          <h1>Pix de teste · Mercado Pago</h1>
          <p className="muted">
            {empresa.nome_fantasia} · {lancamento.referencia}
          </p>
        </div>
      </div>
      <section className="form-card grid gap-4" aria-label="Cobrança de teste">
        <p className="m-0 font-semibold">
          {reais(lancamento.valor)} · Homologação
        </p>
        <p className="muted m-0">
          Use os dados de teste para conferir a aprovação. Este código
          destina-se ao ambiente de testes do Mercado Pago.
        </p>
        {pix && <p className="m-0">{estados[pix.estado]}</p>}
        {imagem && pix?.codigo && (
          <>
            {/* A imagem é gerada localmente a partir do código retornado pela API autenticada. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imagem}
              width={256}
              height={256}
              className="max-w-full rounded-md"
              alt="QR Code Pix de teste"
            />
            <CopiarPixTeste codigo={pix.codigo} />
          </>
        )}
        {(pix?.ordem || lancamento.status !== "P") && (
          <ConsultarPixTeste
            cliente={cliente}
            pagamento={pagamento}
            criada={!!pix?.ordem}
          />
        )}
      </section>
    </>
  );
}
