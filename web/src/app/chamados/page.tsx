import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import {
  formatoDataHora,
  isStatusChamado,
  statusChamado,
} from "@/lib/chamados";
import { Saldo } from "./saldo";

export default async function Chamados({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const { supabase, perfil } = await requireAccess();
  const params = await searchParams;
  const search = (typeof params.q === "string" ? params.q : "")
    .trim()
    .slice(0, 100);
  const status = isStatusChamado(params.status) ? params.status : "";
  const parsed = Number(params.page ?? 1);
  const page =
    Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 100000 ? parsed : 1;
  const size = 20;
  const staff = perfil.papel !== "cliente";
  let query = supabase
    .from("chamados")
    .select("id,titulo,status,created_at,clientes(nome_fantasia)", {
      count: "exact",
    })
    .order("created_at", { ascending: false })
    .order("id");
  if (!staff && perfil.cliente_id)
    query = query.eq("cliente_id", perfil.cliente_id);
  if (search)
    query = query.ilike(
      "titulo",
      "%" + search.replace(/[\\%_]/g, "\\$&") + "%",
    );
  if (status) query = query.eq("status", status);
  const [lista, saldo] = await Promise.all([
    query.range((page - 1) * size, page * size - 1),
    perfil.cliente_id
      ? supabase
          .rpc("saldo_horas", { p_cliente_id: perfil.cliente_id })
          .single()
      : null,
  ]);
  if (lista.error || saldo?.error)
    throw new Error("Não foi possível consultar os chamados.");
  const quantidade = lista.count ?? 0;
  const href = (numero: number) =>
    "/chamados?" +
    new URLSearchParams({ q: search, status, page: String(numero) });
  return (
    <>
      <div className="page-heading">
        <h1>{staff ? "Chamados" : "Meus chamados"}</h1>
        <Link className="button" href="/chamados/novo">
          + Novo chamado
        </Link>
      </div>
      {saldo?.data && <Saldo saldo={saldo.data} />}
      <section className="table-card" aria-label="Lista de chamados">
        <div className="table-toolbar">
          <h2>
            {quantidade} {quantidade === 1 ? "chamado" : "chamados"}
          </h2>
          <form className="helpdesk-filtros">
            <label className="sr-only" htmlFor="busca-chamados">
              Buscar por título
            </label>
            <input
              name="q"
              id="busca-chamados"
              defaultValue={search}
              type="search"
              placeholder="Buscar por título…"
            />
            <label className="sr-only" htmlFor="estado-chamados">
              Filtrar por estado
            </label>
            <select id="estado-chamados" name="status" defaultValue={status}>
              <option value="">Todos os estados</option>
              {Object.entries(statusChamado).map(([valor, nome]) => (
                <option key={valor} value={valor}>
                  {nome}
                </option>
              ))}
            </select>
            <button className="secondary">Filtrar</button>
          </form>
        </div>
        {lista.data?.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Chamado</th>
                  {staff && <th>Cliente</th>}
                  <th>Estado</th>
                  <th>Abertura</th>
                </tr>
              </thead>
              <tbody>
                {lista.data.map((chamado) => (
                  <tr key={chamado.id}>
                    <td>
                      <strong>
                        <Link href={"/chamados/" + chamado.id}>
                          {chamado.titulo}
                        </Link>
                      </strong>
                    </td>
                    {staff && <td>{chamado.clientes?.nome_fantasia}</td>}
                    <td>
                      <span
                        className={
                          "badge " + (chamado.status === "E" ? "green" : "gray")
                        }
                      >
                        {statusChamado[chamado.status]}
                      </span>
                    </td>
                    <td>{formatoDataHora(chamado.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <h3>Nenhum chamado encontrado</h3>
          </div>
        )}
        {(page > 1 || page * size < quantidade) && (
          <div className="pagination">
            <span>Página {page}</span>
            <div>
              {page > 1 && <Link href={href(page - 1)}>← Anterior</Link>}
              {page * size < quantidade && (
                <Link href={href(page + 1)}>Próxima →</Link>
              )}
            </div>
          </div>
        )}
      </section>
    </>
  );
}
