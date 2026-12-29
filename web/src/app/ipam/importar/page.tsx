import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { listarClientes } from "../dados";
import { ImportacaoPhpIpam } from "./form";

export default async function ImportarPhpIpam() {
  const { supabase } = await requireAdmin();
  const clientes = await listarClientes(supabase);
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href="/ipam">← IPAM</Link>
          <h1>Importar do phpIPAM</h1>
          <p className="muted">
            Confira cada aba e selecione o cliente de destino antes de gravar.
          </p>
        </div>
      </div>
      <ImportacaoPhpIpam
        clientes={clientes.map(({ id, nome_fantasia }) => ({
          id,
          nome: nome_fantasia,
        }))}
      />
    </>
  );
}
