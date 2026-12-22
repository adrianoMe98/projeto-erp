import Link from "next/link";
import { chaveRecebimento, configuracaoTelegram } from "@/lib/lembretes";
import { FormTelegram } from "../../cobrancas/preferencias";
import { acessoFinanceiro } from "../../dados";
import { PerfilForm, RepresentanteForm } from "../../forms";

export default async function EditarPerfil({
  params,
}: {
  params: Promise<{ cliente: string }>;
}) {
  const { cliente } = await params;
  const {
    empresa,
    supabase,
    perfil: usuario,
  } = await acessoFinanceiro(cliente, true);
  const [perfil, dados, telegram, chave] = await Promise.all([
    supabase
      .from("financeiro_clientes")
      .select("*")
      .eq("cliente_id", cliente)
      .maybeSingle(),
    supabase
      .from("dados_contratuais")
      .select("*")
      .eq("cliente_id", cliente)
      .maybeSingle(),
    supabase.rpc("financeiro_avisos_telegram", { p_cliente: cliente }),
    chaveRecebimento(supabase),
  ]);
  if (perfil.error || dados.error || telegram.error)
    throw new Error("Não foi possível carregar o perfil financeiro.");
  const motivo =
    !perfil.data?.recorrencia_inicio || perfil.data.forma_pagamento !== "PIX"
      ? "Salve o perfil com pagamento Pix e uma primeira competência automática."
      : !chave
        ? "Cadastre a chave Pix em Cobranças mensais."
        : !configuracaoTelegram()
          ? "O bot está desligado. Configure o Telegram no servidor para agendar envios."
          : null;
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href={"/financeiro/" + cliente}>← Contratos e financeiro</Link>
          <h1>Perfil financeiro e dados contratuais</h1>
          <p className="muted">{empresa.nome_fantasia}</p>
        </div>
      </div>
      <div className="financeiro-secoes">
        <PerfilForm cliente={cliente} perfil={perfil.data ?? undefined} />
        <section
          className="form-card grid gap-3"
          aria-label="Telegram automático"
        >
          <h2 className="m-0">Telegram automático</h2>
          <p className="muted m-0 text-sm">
            {telegram.data
              ? `Até ${telegram.data} avisos por mensalidade. ${motivo ? "Envios pausados." : ""}`
              : "Nenhum vínculo automático."}{" "}
            {motivo}
          </p>
          {usuario.papel === "admin" && (!motivo || telegram.data) && (
            <FormTelegram
              cliente={cliente}
              avisos={telegram.data}
              habilitado={!motivo}
            />
          )}
        </section>
        <RepresentanteForm
          cliente={cliente}
          dados={dados.data ?? undefined}
          representante={empresa.contato_principal}
        />
      </div>
    </>
  );
}
