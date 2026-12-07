import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { EquipamentoForm } from "../../forms";

export default async function NovoEquipamento({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { supabase } = await requireAccess(true);
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { data, error } = await supabase
    .from("chamados")
    .select("clientes(nome_fantasia)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Não foi possível consultar o chamado.");
  if (!data) notFound();
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Cadastrar equipamento</h1>
          <p className="muted">{data.clientes?.nome_fantasia}</p>
        </div>
      </div>
      <EquipamentoForm id={id} />
    </>
  );
}
