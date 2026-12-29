import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { FormularioPreCadastros } from "./form";

export default async function ImportarClientes() {
  await requireAdmin();
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href="/clientes">← Clientes</Link>
          <h1>Importar clientes</h1>
          <p className="muted">
            Inclua os nomes e endereços. Complete o CNPJ e o contato principal
            na carteira de clientes.
          </p>
        </div>
      </div>
      <FormularioPreCadastros />
    </>
  );
}
