import Link from "next/link";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/chamados";
import { dataRecife } from "@/lib/financeiro";
import { acessoFinanceiro } from "../../dados";
import { AnexoForm, ContratoForm } from "../../forms";

export default async function EditarContrato({
  params,
  searchParams,
}: {
  params: Promise<{ cliente: string }>;
  searchParams: Promise<{ editar?: string; salvo?: string; anexo?: string }>;
}) {
  const { cliente } = await params;
  const { editar, salvo, anexo } = await searchParams;
  const { empresa, supabase } = await acessoFinanceiro(cliente, true);
  if (editar && !isUuid(editar)) notFound();
  const [registro, modelos] = await Promise.all([
    editar
      ? supabase
          .from("contratos")
          .select("*")
          .eq("id", editar)
          .eq("cliente_id", cliente)
          .maybeSingle()
      : null,
    supabase
      .from("modelos_contrato")
      .select("id,nome")
      .order("nome")
      .order("id"),
  ]);
  if (registro?.error || modelos.error)
    throw new Error("Não foi possível consultar o contrato.");
  if (editar && !registro?.data) notFound();
  const contrato = registro?.data ?? undefined;
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href={"/financeiro/" + cliente}>← Contratos e financeiro</Link>
          <h1>{editar ? "Editar contrato" : "Novo contrato"}</h1>
          <p className="muted">{empresa.nome_fantasia}</p>
        </div>
        {contrato?.modelo_id && (
          <Link
            className="button secondary"
            href={
              "/financeiro/" + cliente + "/contrato/" + contrato.id + "/minuta"
            }
          >
            Visualizar minuta
          </Link>
        )}
      </div>
      {salvo === "1" && (
        <p className="notice" role="status">
          Contrato salvo.
        </p>
      )}
      {anexo === "1" && (
        <p className="notice" role="status">
          PDF assinado anexado.
        </p>
      )}
      <div className="financeiro-secoes">
        <ContratoForm
          key={editar ?? "novo"}
          cliente={cliente}
          contrato={contrato}
          modelos={modelos.data}
          inicio={dataRecife()}
        />
        {contrato && <AnexoForm cliente={cliente} contrato={contrato} />}
      </div>
    </>
  );
}
