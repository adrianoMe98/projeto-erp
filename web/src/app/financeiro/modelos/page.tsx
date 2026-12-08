import Link from "next/link";
import { notFound } from "next/navigation";
import { Paginacao } from "@/app/ipam/componentes";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { paginacao } from "@/lib/ipam";
import { ModeloForm } from "../forms";

export default async function Modelos({
  searchParams,
}: {
  searchParams: Promise<{ editar?: string; pagina?: string }>;
}) {
  const { supabase } = await requireAccess(true);
  const { editar, pagina: numero } = await searchParams;
  if (editar && !isUuid(editar)) notFound();
  const pagina = paginacao(numero);
  const tamanho = 20;
  const [modelos, registro] = await Promise.all([
    supabase
      .from("modelos_contrato")
      .select("id,nome", { count: "exact" })
      .order("nome")
      .order("id")
      .range((pagina - 1) * tamanho, pagina * tamanho - 1),
    editar
      ? supabase
          .from("modelos_contrato")
          .select("*")
          .eq("id", editar)
          .maybeSingle()
      : null,
  ]);
  if (modelos.error || registro?.error)
    throw new Error("Não foi possível consultar os modelos.");
  if (editar && !registro?.data) notFound();
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href="/financeiro">← Financeiro</Link>
          <h1>Modelos de contrato</h1>
        </div>
      </div>
      <div className="financeiro-secoes">
        <section className="table-card" aria-label="Modelos cadastrados">
          {modelos.data.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Modelo</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {modelos.data.map((modelo) => (
                    <tr key={modelo.id}>
                      <td>{modelo.nome}</td>
                      <td>
                        <Link
                          href={
                            "/financeiro/modelos?editar=" +
                            modelo.id +
                            "&pagina=" +
                            pagina
                          }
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
              <h2>Nenhum modelo nesta página</h2>
            </div>
          )}
          <Paginacao
            pagina={pagina}
            tamanho={tamanho}
            total={modelos.count ?? 0}
            href={(p) => "/financeiro/modelos?pagina=" + p}
          />
        </section>
        <ModeloForm
          key={editar ?? "novo"}
          modelo={registro?.data ?? undefined}
        />
      </div>
    </>
  );
}
