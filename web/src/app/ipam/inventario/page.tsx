import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { isUuid, tiposEquipamento } from "@/lib/chamados";
import type { Equipamento } from "@/lib/database.types";
import { paginacao, tiposInventario, type TipoInventario } from "@/lib/ipam";
import type { SecaoIpam, Vlan, Vrf } from "@/lib/ipam.types";
import { EscolherCliente, Paginacao } from "../componentes";
import { listarClientes } from "../dados";
import { InventarioForm, VlansLoteForm } from "./forms";

function detalhes(registro: Equipamento | Vlan | SecaoIpam | Vrf) {
  if ("tipo" in registro)
    return [
      tiposEquipamento[registro.tipo],
      registro.ip_gerencia,
      registro.ativo ? "Ativo" : "Inativo",
    ]
      .filter(Boolean)
      .join(" · ");
  if ("numero" in registro)
    return [String(registro.numero), registro.interface]
      .filter(Boolean)
      .join(" · ");
  if ("ordem" in registro)
    return [registro.descricao, "Ordem " + registro.ordem]
      .filter(Boolean)
      .join(" · ");
  return [registro.descricao, registro.route_distinguisher]
    .filter(Boolean)
    .join(" · ");
}

export default async function Inventario({
  searchParams,
}: {
  searchParams: Promise<{
    cliente?: string;
    tipo?: string;
    editar?: string;
    pagina?: string;
  }>;
}) {
  const { supabase } = await requireAccess(true);
  const { cliente, tipo, editar, pagina: numero } = await searchParams;
  const tabela =
    typeof tipo === "string" && Object.hasOwn(tiposInventario, tipo)
      ? (tipo as TipoInventario)
      : "equipamentos";
  const clientes = await listarClientes(supabase);
  if (!isUuid(cliente))
    return (
      <>
        <div className="page-heading">
          <div>
            <Link href="/ipam">← IPAM</Link>
            <h1>Inventário</h1>
          </div>
        </div>
        <EscolherCliente
          clientes={clientes}
          acao="/ipam/inventario"
          tipo={tabela}
        />
      </>
    );
  if (editar && !isUuid(editar)) notFound();

  const pagina = paginacao(numero);
  const tamanho = 25;
  const [empresa, lista, registro, equipamentos] = await Promise.all([
    supabase
      .from("clientes")
      .select("nome_fantasia")
      .eq("id", cliente)
      .maybeSingle(),
    supabase
      .from(tabela)
      .select("*", { count: "exact" })
      .eq("cliente_id", cliente)
      .order("nome")
      .order("id")
      .range((pagina - 1) * tamanho, pagina * tamanho - 1),
    editar
      ? supabase
          .from(tabela)
          .select("*")
          .eq("id", editar)
          .eq("cliente_id", cliente)
          .maybeSingle()
      : null,
    tabela === "vlans"
      ? supabase
          .from("equipamentos")
          .select("id,nome")
          .eq("cliente_id", cliente)
          .order("nome")
      : null,
  ]);
  if (empresa.error || lista.error || registro?.error || equipamentos?.error)
    throw new Error("Não foi possível consultar o inventário.");
  if (!empresa.data || (editar && !registro?.data)) notFound();
  const defaults = Object.fromEntries(
    Object.entries(registro?.data ?? {}).map(([chave, valor]) => [
      chave,
      String(valor ?? ""),
    ]),
  );
  const link = (tab: TipoInventario, extras: Record<string, string> = {}) =>
    "/ipam/inventario?" +
    new URLSearchParams({ cliente, tipo: tab, ...extras });
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href={"/ipam?cliente=" + cliente}>← IPAM</Link>
          <h1>Inventário</h1>
          <p className="muted">{empresa.data.nome_fantasia}</p>
        </div>
        <Link
          className="button secondary"
          href={"/ipam/inventario?tipo=" + tabela}
        >
          Trocar cliente
        </Link>
      </div>
      <nav className="ipam-tabs" aria-label="Cadastros de infraestrutura">
        {Object.entries(tiposInventario).map(([chave, titulo]) => (
          <Link
            key={chave}
            className={"button " + (chave === tabela ? "" : "secondary")}
            href={link(chave as TipoInventario)}
            aria-current={chave === tabela ? "page" : undefined}
          >
            {titulo}
          </Link>
        ))}
      </nav>
      <div className="ipam-secoes">
        <section className="table-card" aria-label={tiposInventario[tabela]}>
          <div className="table-toolbar">
            <h2>{tiposInventario[tabela]}</h2>
          </div>
          {lista.data.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th>Detalhes</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {lista.data.map((item) => (
                    <tr key={item.id}>
                      <td>{item.nome}</td>
                      <td>{detalhes(item) || "—"}</td>
                      <td>
                        <Link
                          href={link(tabela, {
                            editar: item.id,
                            pagina: String(pagina),
                          })}
                        >
                          Editar
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              <h3>Nenhum cadastro nesta página</h3>
            </div>
          )}
          <Paginacao
            pagina={pagina}
            tamanho={tamanho}
            total={lista.count ?? 0}
            href={(n) => link(tabela, { pagina: String(n) })}
          />
        </section>
        <InventarioForm
          key={tabela + (editar ?? "")}
          tabela={tabela}
          cliente={cliente}
          id={editar ?? null}
          defaults={defaults}
          equipamentos={equipamentos?.data ?? []}
        />
        {tabela === "vlans" && (
          <VlansLoteForm
            cliente={cliente}
            equipamentos={equipamentos?.data ?? []}
          />
        )}
      </div>
    </>
  );
}
