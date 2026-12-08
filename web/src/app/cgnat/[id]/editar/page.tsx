import Link from "next/link";
import { buscarPlanoCgnat } from "../../dados";
import { PlanoCgnatForm } from "../../forms";

export default async function EditarPlanoCgnat({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { plano } = await buscarPlanoCgnat(id);
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href={"/cgnat/" + id}>← {plano.nome}</Link>
          <h1>Editar plano CGNAT</h1>
          <p className="muted">{plano.clientes?.nome_fantasia}</p>
        </div>
      </div>
      <PlanoCgnatForm plano={plano} />
    </>
  );
}
