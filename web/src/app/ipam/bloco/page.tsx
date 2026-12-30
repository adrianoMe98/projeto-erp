import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { calcularCidr } from "@/lib/cidr";
import { EscolherCliente } from "../componentes";
import { buscarBloco, inventarioDoCliente, listarClientes } from "../dados";
import { SubredeForm } from "../forms";

export default async function EditarBloco({
  searchParams,
}: {
  searchParams: Promise<{
    cliente?: string;
    pai?: string;
    editar?: string;
    prefixo?: string;
  }>;
}) {
  const { supabase } = await requireAccess(true);
  const params = await searchParams;
  const rede = params.editar
    ? await buscarBloco(supabase, params.editar)
    : undefined;
  const idPai = rede ? rede.rede_pai_id : params.pai;
  const pai = idPai ? await buscarBloco(supabase, idPai) : undefined;
  const cliente = rede?.cliente_id ?? pai?.cliente_id ?? params.cliente;
  if (!isUuid(cliente)) {
    const clientes = await listarClientes(supabase);
    return (
      <>
        <div className="page-heading">
          <h1>Novo bloco IP</h1>
        </div>
        <EscolherCliente clientes={clientes} acao="/ipam/bloco" />
      </>
    );
  }
  const [empresa, inventario] = await Promise.all([
    supabase
      .from("clientes")
      .select("nome_fantasia")
      .eq("id", cliente)
      .maybeSingle(),
    inventarioDoCliente(supabase, cliente),
  ]);
  if (empresa.error) throw new Error("Não foi possível consultar a empresa.");
  if (!empresa.data) notFound();
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href={pai ? "/ipam/" + pai.id : "/ipam"}>
            ← {pai ? <code>{pai.prefixo}</code> : "IPAM"}
          </Link>
          <h1>
            {rede
              ? "Editar bloco IP"
              : pai
                ? "Novo bloco filho"
                : "Novo bloco IP"}
          </h1>
          <p className="muted">{empresa.data.nome_fantasia}</p>
        </div>
        <Link
          className="button secondary"
          href={"/ipam/inventario?cliente=" + cliente}
        >
          Inventário da empresa
        </Link>
      </div>
      <SubredeForm
        cliente={cliente}
        rede={rede}
        pai={pai}
        prefixoInicial={
          pai && !rede && typeof params.prefixo === "string"
            ? calcularCidr(params.prefixo)?.cidr
            : undefined
        }
        secoes={inventario.secoes}
        vrfs={inventario.vrfs}
        equipamentos={inventario.equipamentos}
        vlans={inventario.vlans.map((item) => ({
          id: item.id,
          nome: item.numero + " · " + item.nome,
        }))}
      />
    </>
  );
}
