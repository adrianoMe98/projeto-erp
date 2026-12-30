import Link from "next/link";
import { Paginacao } from "@/app/ipam/componentes";
import { competenciaMensal } from "@/lib/cobrancas";
import { dataRecife } from "@/lib/financeiro";
import { paginacao } from "@/lib/ipam";
import { acessoFinanceiro } from "../../dados";

const resultados = {
  informado: "Envio manual informado",
  reservado: "Sem confirmação",
  aceito: "Aceito pelo Telegram",
  recusado: "Recusado pelo Telegram",
  incerto: "Envio incerto",
};
const horario = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Recife",
});

export default async function HistoricoLembretes({
  params,
  searchParams,
}: {
  params: Promise<{ cliente: string }>;
  searchParams: Promise<{ mes?: string; pagina?: string }>;
}) {
  const { cliente } = await params;
  const { supabase, empresa } = await acessoFinanceiro(cliente, true);
  const filtros = await searchParams;
  const mes =
    competenciaMensal(filtros.mes) ?? dataRecife().slice(0, 7) + "-01";
  const pagina = paginacao(filtros.pagina);
  const caixa = "/financeiro/" + cliente + "/lembretes";
  const tamanho = 20;
  const { data, error, count } = await supabase
    .rpc(
      "financeiro_historico_lembretes",
      {
        p_cliente: cliente,
        p_mes: mes,
      },
      { count: "exact" },
    )
    .order("registrado_em", { ascending: false })
    .order("id")
    .range((pagina - 1) * tamanho, pagina * tamanho - 1);
  if (error)
    throw new Error("Não foi possível consultar o histórico de lembretes.");
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href={"/financeiro/cobrancas?cliente=" + cliente}>
            ← Cobranças mensais
          </Link>
          <h1>Histórico de lembretes</h1>
          <p className="muted">{empresa.nome_fantasia}</p>
        </div>
      </div>
      <div className="financeiro-secoes">
        <form
          action={caixa}
          className="form-card grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
        >
          <label>
            Mês do envio
            <input
              required
              name="mes"
              type="month"
              defaultValue={mes.slice(0, 7)}
            />
          </label>
          <button className="secondary">Filtrar</button>
        </form>
        <section className="table-card" aria-label="Envios de lembretes">
          {data.length === 0 ? (
            <div className="empty">
              <h2>Nenhum envio registrado neste mês</h2>
            </div>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Horário</th>
                    <th>Referência</th>
                    <th>Canal</th>
                    <th>Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((aviso) => (
                    <tr key={aviso.id}>
                      <td>{horario.format(new Date(aviso.registrado_em))}</td>
                      <td>{aviso.referencia}</td>
                      <td>
                        {aviso.canal === "whatsapp" ? "WhatsApp" : "Telegram"}
                      </td>
                      <td>{resultados[aviso.resultado]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Paginacao
            pagina={pagina}
            tamanho={tamanho}
            total={count ?? 0}
            href={(p) =>
              caixa +
              "?" +
              new URLSearchParams({ mes: mes.slice(0, 7), pagina: String(p) })
            }
          />
        </section>
      </div>
    </>
  );
}
