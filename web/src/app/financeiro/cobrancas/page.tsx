import Link from "next/link";
import { Paginacao } from "@/app/ipam/componentes";
import { listarClientes } from "@/app/ipam/dados";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import {
  competenciaMensal,
  estadosCarteira,
  mensagemCobranca,
} from "@/lib/cobrancas";
import { dataBrasileira, dataRecife, reais } from "@/lib/financeiro";
import type { EstadoCarteira, LinhaCarteira } from "@/lib/financeiro.types";
import { paginacao } from "@/lib/ipam";
import { GerarMensalidades } from "./gerar";

const rota = "/financeiro/cobrancas";

function WhatsApp({ item }: { item: LinhaCarteira }) {
  if (item.estado === "pago" || !item.cliente_ativo || !item.whatsapp_cobranca)
    return null;
  const chave =
    item.forma_pagamento === "PIX"
      ? process.env.ERP_PIX_CHAVE_RECEBIMENTO?.trim()
      : undefined;
  const msg = mensagemCobranca({ ...item, estado: item.estado }, chave);
  const href =
    "https://wa.me/" +
    item.whatsapp_cobranca.slice(1) +
    "?text=" +
    encodeURIComponent(msg);
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      Abrir WhatsApp
    </a>
  );
}

export default async function Cobrancas({
  searchParams,
}: {
  searchParams: Promise<{
    mes?: string;
    cliente?: string;
    estado?: string;
    pagina?: string;
  }>;
}) {
  const { supabase } = await requireAccess(true);
  const filtros = await searchParams;
  const mes =
    competenciaMensal(filtros.mes) ?? dataRecife().slice(0, 7) + "-01";
  const competencia = mes.slice(0, 7);
  const cliente = isUuid(filtros.cliente) ? filtros.cliente : "";
  const estado =
    typeof filtros.estado === "string" &&
    Object.hasOwn(estadosCarteira, filtros.estado)
      ? (filtros.estado as EstadoCarteira)
      : "";
  const pagina = paginacao(filtros.pagina);
  const tamanho = 20;
  let consulta = supabase
    .from("financeiro_carteira")
    .select("*", { count: "exact" })
    .eq("mes", mes);
  if (cliente) consulta = consulta.eq("cliente_id", cliente);
  if (estado) consulta = consulta.eq("estado", estado);
  const [lancamentos, totais, clientes] = await Promise.all([
    consulta
      .order("data_vencimento")
      .order("id")
      .range((pagina - 1) * tamanho, pagina * tamanho - 1),
    supabase.rpc("financeiro_totais_mes", {
      p_mes: mes,
      p_cliente: cliente || undefined,
    }),
    listarClientes(supabase),
  ]);
  if (lancamentos.error || totais.error)
    throw new Error("Não foi possível consultar as cobranças mensais.");
  const totaisPorEstado = new Map(
    totais.data.map((item) => [item.estado, item]),
  );
  const link = (status: string, p = 1) =>
    rota +
    "?" +
    new URLSearchParams({
      mes: competencia,
      cliente,
      estado: status,
      pagina: String(p),
    });

  return (
    <>
      <div className="page-heading">
        <h1>Cobranças mensais</h1>
        <Link className="button secondary" href="/financeiro">
          Clientes e contratos
        </Link>
      </div>
      <div className="financeiro-secoes">
        <section className="form-card grid gap-4" aria-label="Competência">
          <form action={rota} className="grid items-end gap-3 md:grid-cols-4">
            <label>
              Competência
              <input
                type="month"
                name="mes"
                defaultValue={competencia}
                required
              />
            </label>
            <label>
              Empresa
              <select name="cliente" defaultValue={cliente}>
                <option value="">Todas as empresas</option>
                {clientes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome_fantasia}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Situação
              <select name="estado" defaultValue={estado}>
                <option value="">Todas as situações</option>
                {Object.entries(estadosCarteira).map(([id, nome]) => (
                  <option key={id} value={id}>
                    {nome}
                  </option>
                ))}
              </select>
            </label>
            <button className="secondary mb-2">Filtrar</button>
          </form>
          <GerarMensalidades
            key={mes + cliente}
            mes={competencia}
            cliente={cliente}
          />
        </section>
        <section
          aria-label="Resumo das cobranças"
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        >
          {Object.entries(estadosCarteira).map(([id, nome]) => {
            const total = totaisPorEstado.get(id as EstadoCarteira);
            return (
              <Link key={id} className="form-card grid gap-1" href={link(id)}>
                <span className="muted">{nome}</span>
                <strong className="text-xl">
                  {reais(Number(total?.valor ?? 0))}
                </strong>
                <span>{total?.quantidade ?? 0} lançamento(s)</span>
              </Link>
            );
          })}
        </section>
        <section className="table-card" aria-label="Lançamentos do mês">
          {lancamentos.data.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Referência</th>
                    <th>Valor</th>
                    <th>Vencimento</th>
                    <th>Pagamento</th>
                    <th>Situação</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {lancamentos.data.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <Link href={"/financeiro/" + item.cliente_id}>
                          {item.nome_fantasia}
                        </Link>
                      </td>
                      <td>
                        {item.referencia}
                        {item.recorrente && (
                          <small className="block muted">Mensalidade</small>
                        )}
                      </td>
                      <td>{reais(item.valor)}</td>
                      <td>{dataBrasileira(item.data_vencimento)}</td>
                      <td>
                        {item.data_pagamento
                          ? dataBrasileira(item.data_pagamento)
                          : "—"}
                      </td>
                      <td>
                        <span
                          className={
                            item.estado === "pago"
                              ? "badge green"
                              : "badge gray"
                          }
                        >
                          {estadosCarteira[item.estado]}
                        </span>
                      </td>
                      <td>
                        <div className="financeiro-acoes">
                          <Link
                            href={`/financeiro/${item.cliente_id}/pagamento?editar=${item.id}`}
                          >
                            Editar lançamento
                          </Link>
                          <WhatsApp item={item} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              <h2>Nenhum lançamento para esta seleção</h2>
            </div>
          )}
          <Paginacao
            pagina={pagina}
            tamanho={tamanho}
            total={lancamentos.count ?? 0}
            href={(p) => link(estado, p)}
          />
        </section>
      </div>
    </>
  );
}
