import Link from "next/link";
import { Paginacao } from "@/app/ipam/componentes";
import { estadoDaCobranca, estadosCarteira } from "@/lib/cobrancas";
import {
  dataBrasileira,
  dataRecife,
  estadosPagamento,
  formasPagamento,
  isStatusPagamento,
  reais,
} from "@/lib/financeiro";
import { paginacao } from "@/lib/ipam";
import { estadoPix } from "@/lib/pix";
import { acessoFinanceiro } from "../dados";

export default async function FinanceiroCliente({
  params,
  searchParams,
}: {
  params: Promise<{ cliente: string }>;
  searchParams: Promise<{
    status?: string;
    pagamentos?: string;
    contratos?: string;
  }>;
}) {
  const { cliente } = await params;
  const { supabase, perfil, empresa } = await acessoFinanceiro(cliente);
  const equipe = perfil.papel !== "cliente";
  const filtros = await searchParams;
  const status =
    typeof filtros.status === "string" && isStatusPagamento(filtros.status)
      ? filtros.status
      : "";
  const paginaPagamentos = paginacao(filtros.pagamentos);
  const paginaContratos = paginacao(filtros.contratos);
  const tamanho = 20;
  const hoje = dataRecife();
  let extrato = supabase
    .from("pagamentos")
    .select("*", { count: "exact" })
    .eq("cliente_id", cliente)
    .order("data_vencimento", { ascending: false })
    .order("id");
  if (status === "P") extrato = extrato.eq("status", "P");
  if (status === "T")
    extrato = extrato.neq("status", "P").lt("data_vencimento", hoje);
  if (status === "A")
    extrato = extrato.neq("status", "P").gte("data_vencimento", hoje);
  const [financeiro, pagamentos, contratos, pix] = await Promise.all([
    supabase.rpc("financeiro_resumo", { p_cliente: cliente }).maybeSingle(),
    extrato.range(
      (paginaPagamentos - 1) * tamanho,
      paginaPagamentos * tamanho - 1,
    ),
    supabase
      .rpc("contratos_listar", { p_cliente: cliente }, { count: "exact" })
      .range((paginaContratos - 1) * tamanho, paginaContratos * tamanho - 1),
    supabase.rpc("pix_simulado_habilitado"),
  ]);
  if (financeiro.error || pagamentos.error || contratos.error || pix.error)
    throw new Error("Não foi possível consultar o financeiro.");
  const cobrancas =
    pix.data && pagamentos.data.length
      ? await supabase
          .from("pix_cobrancas")
          .select("id,pagamento_id,status,expira_em,valor")
          .in(
            "pagamento_id",
            pagamentos.data.map((pagamento) => pagamento.id),
          )
          .in("status", ["pendente", "paga"])
      : null;
  if (cobrancas?.error)
    throw new Error("Não foi possível consultar as cobranças simuladas.");
  const porPagamento = new Map(
    cobrancas?.data?.map((item) => [item.pagamento_id, item]),
  );
  const base = "/financeiro/" + cliente;
  const link = (pagamentos: number, contratos: number) =>
    base +
    "?" +
    new URLSearchParams({
      status,
      pagamentos: String(pagamentos),
      contratos: String(contratos),
    });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Contratos e financeiro</h1>
          <p className="muted">{empresa.nome_fantasia}</p>
        </div>
        {equipe && (
          <div className="financeiro-acoes">
            <Link
              className="button"
              href={"/financeiro/cobrancas?cliente=" + cliente}
            >
              Cobranças mensais
            </Link>
            <Link className="button secondary" href="/financeiro">
              Trocar cliente
            </Link>
            <Link className="button secondary" href="/financeiro/modelos">
              Modelos de contrato
            </Link>
          </div>
        )}
      </div>
      <div className="financeiro-secoes">
        <section className="table-card" aria-label="Perfil financeiro">
          <div className="table-toolbar">
            <h2>Perfil financeiro</h2>
            {equipe && (
              <Link href={base + "/perfil"}>
                Editar perfil e dados contratuais
              </Link>
            )}
          </div>
          {financeiro.data ? (
            <dl className="financeiro-perfil">
              <div>
                <dt>Mensalidade</dt>
                <dd>{reais(financeiro.data.valor_mensalidade)}</dd>
              </div>
              <div>
                <dt>Dia do vencimento</dt>
                <dd>{financeiro.data.dia_vencimento}</dd>
              </div>
              <div>
                <dt>Forma de pagamento</dt>
                <dd>{formasPagamento[financeiro.data.forma_pagamento]}</dd>
              </div>
            </dl>
          ) : (
            <div className="empty">
              <h3>Perfil financeiro ainda sem cadastro</h3>
            </div>
          )}
        </section>
        <section className="table-card" aria-label="Contratos">
          <div className="table-toolbar">
            <h2>Contratos</h2>
            {equipe && (
              <Link className="button" href={base + "/contrato"}>
                + Novo contrato
              </Link>
            )}
          </div>
          {contratos.data.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Modelo</th>
                    <th>Início</th>
                    <th>Vencimento</th>
                    <th>Situação</th>
                    <th>Documento</th>
                    {equipe && <th>Ações</th>}
                  </tr>
                </thead>
                <tbody>
                  {contratos.data.map((contrato) => (
                    <tr key={contrato.id}>
                      <td>{contrato.modelo_nome ?? "Sem modelo"}</td>
                      <td>{dataBrasileira(contrato.data_inicio)}</td>
                      <td>{dataBrasileira(contrato.data_vencimento)}</td>
                      <td>
                        <span
                          className={
                            contrato.ativo ? "badge green" : "badge gray"
                          }
                        >
                          {contrato.ativo ? "Ativo" : "Inativo"}
                        </span>
                      </td>
                      <td>
                        <div className="financeiro-acoes">
                          {contrato.tem_pdf && (
                            <a
                              href={base + "/contrato/" + contrato.id + "/pdf"}
                            >
                              Baixar PDF assinado
                            </a>
                          )}
                          {contrato.modelo_nome &&
                            (equipe || !contrato.tem_pdf) && (
                              <Link
                                href={
                                  base + "/contrato/" + contrato.id + "/minuta"
                                }
                              >
                                {equipe ? "Visualizar minuta" : "Ler minuta"}
                              </Link>
                            )}
                          {!contrato.tem_pdf && !contrato.modelo_nome && "—"}
                        </div>
                      </td>
                      {equipe && (
                        <td>
                          <Link href={base + "/contrato?editar=" + contrato.id}>
                            Editar contrato
                          </Link>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              <h3>Nenhum contrato nesta página</h3>
            </div>
          )}
          <Paginacao
            pagina={paginaContratos}
            tamanho={tamanho}
            total={contratos.count ?? 0}
            href={(p) => link(paginaPagamentos, p)}
          />
        </section>
        <section className="table-card" aria-label="Histórico de pagamentos">
          <div className="table-toolbar">
            <h2>Histórico de pagamentos</h2>
            <div className="financeiro-acoes">
              <form action={base} className="financeiro-filtro">
                <input type="hidden" name="contratos" value={paginaContratos} />
                <label className="sr-only" htmlFor="status-pagamentos">
                  Estado dos pagamentos
                </label>
                <select
                  id="status-pagamentos"
                  name="status"
                  defaultValue={status}
                >
                  <option value="">Todos os estados</option>
                  {Object.entries(estadosPagamento).map(([codigo, nome]) => (
                    <option key={codigo} value={codigo}>
                      {nome}
                    </option>
                  ))}
                </select>
                <button className="secondary">Filtrar</button>
              </form>
              {equipe && (
                <Link className="button" href={base + "/pagamento"}>
                  + Novo lançamento
                </Link>
              )}
            </div>
          </div>
          {pagamentos.data.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Referência</th>
                    <th>Valor</th>
                    <th>Vencimento</th>
                    <th>Pagamento</th>
                    <th>Estado</th>
                    {pix.data && <th>Pix simulado</th>}
                    {equipe && <th>Ações</th>}
                  </tr>
                </thead>
                <tbody>
                  {pagamentos.data.map((pagamento) => {
                    const cobranca = porPagamento.get(pagamento.id);
                    const estado = estadoDaCobranca(pagamento, hoje);
                    const gerar =
                      equipe &&
                      pagamento.status !== "P" &&
                      (!cobranca ||
                        (cobranca.status !== "paga" &&
                          (estadoPix(cobranca) === "expirada" ||
                            cobranca.valor !== pagamento.valor)));
                    return (
                      <tr key={pagamento.id}>
                        <td>{pagamento.referencia}</td>
                        <td>{reais(pagamento.valor)}</td>
                        <td>{dataBrasileira(pagamento.data_vencimento)}</td>
                        <td>
                          {pagamento.data_pagamento
                            ? dataBrasileira(pagamento.data_pagamento)
                            : "—"}
                        </td>
                        <td>
                          <span
                            className={
                              pagamento.status === "P"
                                ? "badge green"
                                : "badge gray"
                            }
                          >
                            {estadosCarteira[estado]}
                          </span>
                        </td>
                        {pix.data && (
                          <td>
                            <div className="financeiro-acoes">
                              {cobranca && (
                                <Link href={base + "/pix/" + cobranca.id}>
                                  Ver cobrança
                                </Link>
                              )}
                              {gerar && (
                                <Link
                                  href={
                                    base + "/pix/nova?pagamento=" + pagamento.id
                                  }
                                >
                                  {cobranca
                                    ? "Renovar simulação"
                                    : "Gerar Pix simulado"}
                                </Link>
                              )}
                              {!cobranca && !gerar && "—"}
                            </div>
                          </td>
                        )}
                        {equipe && (
                          <td>
                            <Link
                              href={base + "/pagamento?editar=" + pagamento.id}
                            >
                              Editar lançamento
                            </Link>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              <h3>Nenhum lançamento nesta página</h3>
            </div>
          )}
          <Paginacao
            pagina={paginaPagamentos}
            tamanho={tamanho}
            total={pagamentos.count ?? 0}
            href={(p) => link(p, paginaContratos)}
          />
        </section>
      </div>
    </>
  );
}
