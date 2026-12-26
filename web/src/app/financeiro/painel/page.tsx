import Link from "next/link";
import { Paginacao } from "@/app/ipam/componentes";
import { listarClientes } from "@/app/ipam/dados";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { competenciaMensal } from "@/lib/cobrancas";
import { dataBrasileira, dataRecife, reais } from "@/lib/financeiro";
import { paginacao } from "@/lib/ipam";
import { CancelarDespesa, DespesaForm, LerAviso } from "./forms";

const rota = "/financeiro/painel";
const horario = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

export default async function PainelFinanceiro({
  searchParams,
}: {
  searchParams: Promise<{
    mes?: string;
    cliente?: string;
    despesas?: string;
    horas?: string;
    contratos?: string;
  }>;
}) {
  const { supabase } = await requireAccess(true);
  const filtros = await searchParams;
  const hoje = dataRecife();
  const mes = competenciaMensal(filtros.mes) ?? hoje.slice(0, 7) + "-01";
  const seguinte = new Date(mes + "T00:00:00Z");
  seguinte.setUTCMonth(seguinte.getUTCMonth() + 1, 0);
  const cliente = isUuid(filtros.cliente) ? filtros.cliente : "";
  const paginas = {
    despesas: paginacao(filtros.despesas),
    horas: paginacao(filtros.horas),
    contratos: paginacao(filtros.contratos),
  };
  const tamanho = 15;
  const intervalo = (p: number) =>
    [(p - 1) * tamanho, p * tamanho - 1] as const;
  const args = { p_mes: mes, p_cliente: cliente || undefined };
  const link = (chave: keyof typeof paginas, p: number) =>
    rota +
    "?" +
    new URLSearchParams({
      mes: mes.slice(0, 7),
      cliente,
      despesas: String(paginas.despesas),
      horas: String(paginas.horas),
      contratos: String(paginas.contratos),
      [chave]: String(p),
    }) +
    "#" +
    chave;
  let despesas = supabase
    .from("financeiro_despesas")
    .select("*", { count: "exact" })
    .gte("data", mes)
    .lte("data", seguinte.toISOString().slice(0, 10));
  if (cliente) despesas = despesas.eq("cliente_id", cliente);
  const [total, saida, horas, contratos, clientes] = await Promise.all([
    supabase.rpc("financeiro_painel", args).single(),
    despesas
      .order("data", { ascending: false })
      .order("id")
      .range(...intervalo(paginas.despesas)),
    supabase
      .rpc("financeiro_relatorio_horas", args, { count: "exact" })
      .order("empresa")
      .order("cliente_id")
      .range(...intervalo(paginas.horas)),
    supabase
      .rpc(
        "financeiro_renovacoes",
        { p_cliente: args.p_cliente },
        { count: "exact" },
      )
      .order("visto")
      .order("vencimento")
      .order("id")
      .range(...intervalo(paginas.contratos)),
    listarClientes(supabase),
  ]);
  if (total.error || saida.error || horas.error || contratos.error)
    throw new Error("Não foi possível consultar o painel financeiro.");
  const valores = total.data;
  const empresas = new Map(clientes.map((c) => [c.id, c.nome_fantasia]));
  const carteira =
    "/financeiro/cobrancas?" +
    new URLSearchParams({ mes: mes.slice(0, 7), cliente });
  return (
    <>
      <div className="page-heading">
        <h1>Painel financeiro</h1>
        <Link href={carteira} className="button secondary">
          Cobranças mensais
        </Link>
      </div>
      <div className="financeiro-secoes">
        <form
          action={rota}
          className="form-card grid gap-3 md:grid-cols-[1fr_1.5fr_auto] md:items-end"
        >
          <label>
            Mês
            <input
              type="month"
              name="mes"
              defaultValue={mes.slice(0, 7)}
              required
            />
          </label>
          <label>
            Empresa
            <select name="cliente" defaultValue={cliente}>
              <option value="">Todas as empresas</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome_fantasia}
                </option>
              ))}
            </select>
          </label>
          <button className="secondary">Filtrar</button>
        </form>
        <section className="grid gap-3" aria-labelledby="titulo-carteira">
          <h2 id="titulo-carteira" className="m-0">
            Cobranças da competência
          </h2>
          <div className="carteira-totais grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Indicador nome="Total cobrado" valor={valores.cobrado} />
            <Indicador
              nome="Pago da competência"
              valor={valores.recebido_competencia}
            />
            <Indicador nome="A receber" valor={valores.a_receber} />
            <Indicador nome="Em atraso" valor={valores.atrasado} />
          </div>
        </section>
        <section className="grid gap-3" aria-labelledby="titulo-caixa">
          <h2 id="titulo-caixa" className="m-0">
            Caixa do mês
          </h2>
          <p className="muted m-0 text-sm">
            Entradas pela data da baixa e despesas pela data do pagamento.
            {cliente && " O filtro da empresa exclui despesas gerais."}
          </p>
          <div className="carteira-totais grid grid-cols-2 gap-3 xl:grid-cols-3">
            <Indicador nome="Recebido no mês" valor={valores.recebido_caixa} />
            <Indicador nome="Despesas pagas" valor={valores.despesas_caixa} />
            <Indicador nome="Saldo do mês" valor={valores.saldo_caixa} />
          </div>
        </section>
        <section
          id="despesas"
          className="table-card"
          aria-label="Despesas do mês"
        >
          <div className="table-toolbar">
            <h2>Despesas do mês</h2>
          </div>
          <details className="m-4 form-card">
            <summary className="cursor-pointer font-semibold">
              Registrar despesa
            </summary>
            <div className="mt-3">
              <DespesaForm clientes={clientes} cliente={cliente} hoje={hoje} />
            </div>
          </details>
          {saida.data.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Descrição</th>
                    <th>Empresa</th>
                    <th>Valor</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {saida.data.map((d) => (
                    <tr key={d.id}>
                      <td>{dataBrasileira(d.data)}</td>
                      <td>{d.descricao}</td>
                      <td>
                        {d.cliente_id
                          ? (empresas.get(d.cliente_id) ?? "Empresa vinculada")
                          : "Geral"}
                      </td>
                      <td>{reais(d.valor)}</td>
                      <td>
                        {d.cancelada ? (
                          "Cancelada"
                        ) : (
                          <CancelarDespesa id={d.id} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">Nenhuma despesa neste mês.</div>
          )}
          <Paginacao
            pagina={paginas.despesas}
            tamanho={tamanho}
            total={saida.count ?? 0}
            href={(p) => link("despesas", p)}
          />
        </section>
        <section
          id="contratos"
          className="table-card"
          aria-label="Renovações de contratos"
        >
          <div className="table-toolbar">
            <h2>Renovações de contratos</h2>
          </div>
          <p className="muted mx-6">
            Contratos ativos com aviso aos 30 dias, aos 7 dias e no vencimento.
            Marcar como visto encerra só a etapa atual.
          </p>
          {contratos.data.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Vencimento</th>
                    <th>Prazo</th>
                    <th>Aviso da equipe</th>
                  </tr>
                </thead>
                <tbody>
                  {contratos.data.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link
                          href={
                            "/financeiro/" +
                            c.cliente_id +
                            "/contrato?editar=" +
                            c.id
                          }
                        >
                          {c.empresa}
                        </Link>
                      </td>
                      <td>{dataBrasileira(c.vencimento)}</td>
                      <td>
                        {c.dias < 0
                          ? "Vencido"
                          : c.dias === 0
                            ? "Vence hoje"
                            : `${c.dias} dia(s)`}
                      </td>
                      <td>
                        {c.visto ? (
                          "Visto"
                        ) : (
                          <LerAviso
                            id={c.id}
                            vencimento={c.vencimento}
                            etapa={c.etapa}
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">Nenhum contrato próximo do vencimento.</div>
          )}
          <Paginacao
            pagina={paginas.contratos}
            tamanho={tamanho}
            total={contratos.count ?? 0}
            href={(p) => link("contratos", p)}
          />
        </section>
        <section
          id="horas"
          className="table-card"
          aria-label="Relatório mensal de horas"
        >
          <div className="table-toolbar">
            <h2>Relatório mensal de horas</h2>
          </div>
          {horas.data.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Franquia atual</th>
                    <th>Horas apontadas</th>
                    <th>Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {horas.data.map((h) => (
                    <tr key={h.cliente_id}>
                      <td>
                        <Link href={"/financeiro/" + h.cliente_id}>
                          {h.empresa}
                        </Link>
                      </td>
                      <td>{horario.format(h.franquia)} h</td>
                      <td>{horario.format(h.consumidas)} h</td>
                      <td>{horario.format(h.saldo)} h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">Nenhuma empresa nesta seleção.</div>
          )}
          <Paginacao
            pagina={paginas.horas}
            tamanho={tamanho}
            total={horas.count ?? 0}
            href={(p) => link("horas", p)}
          />
        </section>
      </div>
    </>
  );
}

function Indicador({ nome, valor }: { nome: string; valor: number }) {
  return (
    <div className="form-card grid gap-1">
      <span className="muted">{nome}</span>
      <strong className="text-xl">{reais(valor)}</strong>
    </div>
  );
}
