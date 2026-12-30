import { listarClientes } from "@/app/ipam/dados";
import { requireAdmin } from "@/lib/auth";
import { UsuarioForm } from "../form";

export default async function ConvidarUsuario() {
  const { supabase } = await requireAdmin();
  const clientes = await listarClientes(supabase);
  return (
    <>
      <div className="page-heading">
        <h1>Convidar usuário</h1>
      </div>
      <UsuarioForm clientes={clientes} />
    </>
  );
}
