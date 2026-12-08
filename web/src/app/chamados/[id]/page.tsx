import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import {
  formatoDataHora,
  formatoHoras,
  isUuid,
  statusChamado,
} from "@/lib/chamados";
import { Cronometro } from "../cronometro";
import { ChamadoForm, HorasForm } from "../forms";
import { Saldo } from "../saldo";

export default async function DetalheChamado({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { supabase, perfil } = await requireAccess();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let query = supabase
    .from("chamados")
    .select("*,clientes(nome_fantasia)")
    .eq("id", id);
  const staff = perfil.papel !== "cliente";
  if (!staff && perfil.cliente_id)
    query = query.eq("cliente_id", perfil.cliente_id);
  const { data: chamado, error } = await query.maybeSingle();
  if (error) throw new Error("Não foi possível consultar o chamado.");
  if (!chamado) notFound();
  const [saldo, equipamentos, apontamentos] = await Promise.all([
    supabase.rpc("saldo_horas", { p_cliente_id: chamado.cliente_id }).single(),
    staff
      ? supabase
          .from("equipamentos")
          .select("id,nome,ativo")
          .eq("cliente_id", chamado.cliente_id)
          .order("nome")
      : null,
    staff
      ? supabase
          .from("apontamentos")
          .select("*")
          .eq("chamado_id", id)
          .order("data", { ascending: false })
          .order("id")
      : null,
  ]);
  if (saldo.error || equipamentos?.error || apontamentos?.error)
    throw new Error("Não foi possível consultar os dados do chamado.");
  const inicio = chamado.hora_inicio_cronometro;
  const tempoInicial =
    chamado.tempo_acumulado_segundos * 1000 +
    (inicio ? Math.max(0, Date.now() - Date.parse(inicio)) : 0);
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href="/chamados">← Chamados</Link>
          <h1>{chamado.titulo}</h1>
          <p className="muted">
            {chamado.clientes?.nome_fantasia} · Aberto em{" "}
            {formatoDataHora(chamado.created_at)}
          </p>
        </div>
        <span
          className={"badge " + (chamado.status === "E" ? "green" : "gray")}
        >
          {statusChamado[chamado.status]}
        </span>
      </div>
      <Saldo saldo={saldo.data} />
      {staff ? (
        <div className="helpdesk-detalhe">
          <Cronometro
            key={inicio ?? chamado.status}
            tempoInicial={tempoInicial}
            rodando={inicio !== null}
            status={chamado.status}
          />
          <ChamadoForm
            chamado={chamado}
            equipamentos={equipamentos?.data ?? []}
          />
          <HorasForm id={id} />
          <section className="table-card" aria-label="Apontamentos do chamado">
            <div className="table-toolbar">
              <h2>Apontamentos do chamado</h2>
            </div>
            {apontamentos?.data?.length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Atividade</th>
                      <th>Tempo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {apontamentos.data.map((apontamento) => (
                      <tr key={apontamento.id}>
                        <td>
                          {apontamento.data.split("-").reverse().join("/")}
                        </td>
                        <td className="helpdesk-descricao">
                          {apontamento.descricao_atividade}
                        </td>
                        <td>{formatoHoras(apontamento.tempo_gasto)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">
                <h3>Nenhum apontamento registrado</h3>
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="form-card">
          <h2>Descrição do chamado</h2>
          <p className="helpdesk-descricao">{chamado.descricao}</p>
        </section>
      )}
    </>
  );
}
