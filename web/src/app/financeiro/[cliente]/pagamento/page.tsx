import Link from "next/link";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/chamados";
import { acessoFinanceiro } from "../../dados";
import { PagamentoForm } from "../../forms";

export default async function EditarPagamento({
  params,
  searchParams,
}: {
  params: Promise<{ cliente: string }>;
  searchParams: Promise<{ editar?: string }>;
}) {
  const { cliente } = await params;
  const { editar } = await searchParams;
  const { empresa, supabase } = await acessoFinanceiro(cliente, true);
  if (editar && !isUuid(editar)) notFound();
  const registro = editar
    ? await supabase
        .from("pagamentos")
        .select("*")
        .eq("id", editar)
        .eq("cliente_id", cliente)
        .maybeSingle()
    : null;
  if (registro?.error)
    throw new Error("Não foi possível consultar o lançamento.");
  if (editar && !registro?.data) notFound();
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href={"/financeiro/" + cliente}>← Contratos e financeiro</Link>
          <h1>{editar ? "Editar lançamento" : "Novo lançamento"}</h1>
          <p className="muted">{empresa.nome_fantasia}</p>
        </div>
      </div>
      <PagamentoForm
        key={editar ?? "novo"}
        cliente={cliente}
        pagamento={registro?.data ?? undefined}
      />
    </>
  );
}
