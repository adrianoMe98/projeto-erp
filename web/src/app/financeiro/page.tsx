import Link from "next/link";
import { redirect } from "next/navigation";
import { EscolherCliente } from "@/app/ipam/componentes";
import { listarClientes } from "@/app/ipam/dados";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";

export default async function Financeiro({
  searchParams,
}: {
  searchParams: Promise<{ cliente?: string }>;
}) {
  const { supabase, perfil } = await requireAccess();
  if (perfil.papel === "cliente" && perfil.cliente_id)
    redirect("/financeiro/" + perfil.cliente_id);
  const { cliente } = await searchParams;
  if (isUuid(cliente)) redirect("/financeiro/" + cliente);
  const clientes = await listarClientes(supabase);
  return (
    <>
      <div className="page-heading">
        <h1>Contratos e financeiro</h1>
        <div className="financeiro-acoes">
          <Link className="button secondary" href="/financeiro/painel">
            Painel financeiro
          </Link>
          <Link className="button" href="/financeiro/cobrancas">
            Cobranças mensais
          </Link>
          <Link className="button secondary" href="/financeiro/modelos">
            Modelos de contrato
          </Link>
        </div>
      </div>
      <EscolherCliente
        clientes={clientes}
        acao="/financeiro"
        mensagemVazia="Cadastre um cliente para registrar lançamentos e contratos."
      />
    </>
  );
}
