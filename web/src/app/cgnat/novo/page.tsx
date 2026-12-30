import Link from "next/link";
import { listarClientes } from "@/app/ipam/dados";
import { requireAccess } from "@/lib/auth";
import { PlanoCgnatForm } from "../forms";

export default async function NovoPlanoCgnat({
  searchParams,
}: {
  searchParams: Promise<{ cliente?: string }>;
}) {
  const { supabase } = await requireAccess(true);
  const [{ cliente }, clientes] = await Promise.all([
    searchParams,
    listarClientes(supabase),
  ]);
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href="/cgnat">← CGNAT</Link>
          <h1>Novo plano CGNAT</h1>
        </div>
      </div>
      {clientes.length ? (
        <PlanoCgnatForm
          clientes={clientes}
          cliente={
            clientes.some((item) => item.id === cliente) ? cliente : undefined
          }
        />
      ) : (
        <p className="notice">
          Cadastre um cliente para criar um plano CGNAT.{" "}
          <Link href="/clientes/novo">Cadastrar cliente</Link>
        </p>
      )}
    </>
  );
}
