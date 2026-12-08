import { Plus, Router } from "lucide-react";
import Link from "next/link";
import { Paginacao } from "@/app/ipam/componentes";
import { listarClientes } from "@/app/ipam/dados";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { formatarQuantidade, paginacao } from "@/lib/ipam";
import { buscarGeracoesCgnat, tamanhoPaginaCgnat } from "./dados";
import { TabelaGeracoesCgnat } from "./geracoes";

export default async function Cgnat({
  searchParams,
}: {
  searchParams: Promise<{ cliente?: string; estado?: string; pagina?: string }>;
}) {
  const { supabase, perfil } = await requireAccess();
  const filtro = await searchParams;
  const pagina = paginacao(filtro.pagina);
  if (perfil.papel === "cliente") {
    const { geracoes, total } = await buscarGeracoesCgnat(supabase, pagina);
    return (
      <>
        <div className="page-heading">
          <h1>Relatórios CGNAT</h1>
        </div>
        <section className="table-card" aria-label="Relatórios CGNAT">
          <TabelaGeracoesCgnat geracoes={geracoes} equipe={false} />
          <Paginacao
            pagina={pagina}
            tamanho={tamanhoPaginaCgnat}
            total={total}
            href={(n) => "/cgnat?pagina=" + n}
          />
        </section>
      </>
    );
  }

  const cliente = isUuid(filtro.cliente) ? filtro.cliente : "";
  const estado =
    filtro.estado === "ativo" || filtro.estado === "desativado"
      ? filtro.estado
      : "";
  let busca = supabase
    .from("cgnat_planos")
    .select(
      "id,nome,rede_privada,rede_publica,assinantes,ativo,clientes(nome_fantasia)",
      { count: "exact" },
    );
  if (cliente) busca = busca.eq("cliente_id", cliente);
  if (estado) busca = busca.eq("ativo", estado === "ativo");
  const [{ data: planos, count, error }, clientes] = await Promise.all([
    busca
      .order("nome")
      .order("id")
      .range(
        (pagina - 1) * tamanhoPaginaCgnat,
        pagina * tamanhoPaginaCgnat - 1,
      ),
    listarClientes(supabase),
  ]);
  if (error) throw new Error("Não foi possível consultar os planos CGNAT.");
  const novo = "/cgnat/novo" + (cliente ? "?cliente=" + cliente : "");

  return (
    <>
      <div className="page-heading">
        <div className="flex items-start gap-3">
          <span className="ipam-titulo-icone">
            <Router size={23} aria-hidden />
          </span>
          <div>
            <h1>Planos CGNAT</h1>
            <p className="muted">Distribuição de IPs e portas por assinante</p>
          </div>
        </div>
        <Link className="button" href={novo}>
          <Plus size={18} aria-hidden /> Novo plano
        </Link>
      </div>
      <section className="table-card" aria-label="Planos CGNAT">
        <form className="flex flex-wrap items-end gap-3 p-4" action="/cgnat">
          <label>
            Cliente
            <select name="cliente" defaultValue={cliente}>
              <option value="">Todos</option>
              {clientes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome_fantasia}
                </option>
              ))}
            </select>
          </label>
          <label>
            Estado
            <select name="estado" defaultValue={estado}>
              <option value="">Todos</option>
              <option value="ativo">Ativo</option>
              <option value="desativado">Desativado</option>
            </select>
          </label>
          <button className="secondary">Filtrar</button>
        </form>
        {planos.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Plano</th>
                  <th>Cliente</th>
                  <th>Rede privada</th>
                  <th>Rede pública</th>
                  <th>Assinantes</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {planos.map((plano) => (
                  <tr key={plano.id}>
                    <td>
                      <Link href={"/cgnat/" + plano.id}>{plano.nome}</Link>
                    </td>
                    <td>{plano.clientes?.nome_fantasia}</td>
                    <td>
                      <code>{plano.rede_privada}</code>
                    </td>
                    <td>
                      <code>{plano.rede_publica}</code>
                    </td>
                    <td>{formatarQuantidade(plano.assinantes)}</td>
                    <td>
                      <span
                        className={"badge " + (plano.ativo ? "green" : "gray")}
                      >
                        {plano.ativo ? "Ativo" : "Desativado"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <h2>Nenhum plano encontrado</h2>
          </div>
        )}
        <Paginacao
          pagina={pagina}
          tamanho={tamanhoPaginaCgnat}
          total={count ?? 0}
          href={(n) =>
            "/cgnat?" +
            new URLSearchParams({ cliente, estado, pagina: String(n) })
          }
        />
      </section>
    </>
  );
}
