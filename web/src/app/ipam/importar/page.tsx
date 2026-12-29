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
            Confira os blocos, endereços e VLANs antes de gravar. Os cadastros
            existentes são preservados.
          </p>
        </div>
      </div>
      {clientes.length ? (
        <ImportacaoPhpIpam
          clientes={clientes.map(({ id, nome_fantasia }) => ({
            id,
            nome: nome_fantasia,
          }))}
        />
      ) : (
        <p>Cadastre o cliente que receberá os dados no ERP.</p>
      )}
    </>
  );
}
