import { notFound } from "next/navigation";
import { listarClientes } from "@/app/ipam/dados";
import { requireAdmin } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { UsuarioForm } from "../form";

export default async function EditarUsuario({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { supabase, user } = await requireAdmin();
  const { id } = await params;
  if (!isUuid(id) || user.id === id) notFound();
  const [conta, clientes] = await Promise.all([
    supabase.rpc("erp_usuarios", { p_id: id, p_limite: 1 }),
    listarClientes(supabase),
  ]);
  if (conta.error) throw new Error("Não foi possível consultar o usuário.");
  const usuario = conta.data[0];
  if (!usuario) notFound();
  return (
    <>
      <div className="page-heading">
        <h1>{usuario.papel ? "Editar acesso" : "Vincular perfil"}</h1>
      </div>
      <UsuarioForm usuario={usuario} clientes={clientes} />
    </>
  );
}
