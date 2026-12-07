import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { ChamadoForm } from "../forms";

export default async function NovoChamado({
  searchParams,
}: {
  searchParams: Promise<{ cliente?: string }>;
}) {
  const { supabase, perfil } = await requireAccess();
  if (perfil.papel === "cliente")
    return (
      <>
        <div className="page-heading">
          <h1>Novo chamado</h1>
        </div>
        <ChamadoForm />
      </>
    );

  const { cliente } = await searchParams;
  const selecao = isUuid(cliente) ? cliente : undefined;
  const [lista, selecionado] = await Promise.all([
    supabase.from("clientes").select("id,nome_fantasia").order("nome_fantasia"),
    selecao
      ? supabase
          .from("clientes")
          .select("id,nome_fantasia")
          .eq("id", selecao)
          .maybeSingle()
      : null,
  ]);
  if (lista.error || selecionado?.error)
    throw new Error("Não foi possível consultar os clientes.");
  const clientes = lista.data ?? [];
  if (selecionado?.data && !clientes.some(({ id }) => id === selecao))
    clientes.unshift(selecionado.data);
  return (
    <>
      <div className="page-heading">
        <h1>Novo chamado</h1>
      </div>
      {clientes.length ? (
        <ChamadoForm
          clientes={clientes}
          clienteSelecionado={selecionado?.data?.id}
        />
      ) : (
        <div className="form-card">
          <p>Cadastre um cliente para abrir um chamado.</p>
          <Link href="/clientes/novo">Novo cliente</Link>
        </div>
      )}
    </>
  );
}
