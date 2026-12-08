import Link from "next/link";
import { Paginacao } from "@/app/ipam/componentes";
import { formatarQuantidade, paginacao } from "@/lib/ipam";
import {
  buscarGeracoesCgnat,
  buscarPlanoCgnat,
  tamanhoPaginaCgnat,
} from "../dados";
import { GeracaoCgnatForm } from "../forms";
import { TabelaGeracoesCgnat } from "../geracoes";

export default async function DetalhePlanoCgnat({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pagina?: string }>;
}) {
  const [{ id }, consulta] = await Promise.all([params, searchParams]);
  const { supabase, plano } = await buscarPlanoCgnat(id);
  const pagina = paginacao(consulta.pagina);
  const { geracoes, total } = await buscarGeracoesCgnat(supabase, pagina, id);
  const detalhes = [
    ["Rede privada", plano.rede_privada],
    ["Rede pública", plano.rede_publica],
    ["Faixa de portas", plano.porta_inicial + "–" + plano.porta_final],
    ["Portas por assinante", formatarQuantidade(plano.portas_por_assinante)],
    ["Assinantes", formatarQuantidade(plano.assinantes)],
    ["Capacidade da rede pública", formatarQuantidade(plano.capacidade)],
    ["Interface de saída", plano.interface_saida],
    ["ICMP", plano.incluir_icmp ? "Incluído" : "Desativado"],
  ];
  return (
    <div className="grid gap-5">
      <div className="page-heading mb-0">
        <div>
          <Link href="/cgnat">← Planos CGNAT</Link>
          <h1>{plano.nome}</h1>
          <p className="muted">
            {plano.clientes?.nome_fantasia} ·{" "}
            {plano.ativo ? "Ativo" : "Desativado"}
          </p>
        </div>
        <Link className="button secondary" href={"/cgnat/" + id + "/editar"}>
          Editar plano
        </Link>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <section className="form-card grid gap-4">
          <h2>Alocação de IPs e portas</h2>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {detalhes.map(([rotulo, valor]) => (
              <div key={rotulo}>
                <dt className="muted text-xs">{rotulo}</dt>
                <dd className="font-mono font-semibold">{valor}</dd>
              </div>
            ))}
          </dl>
          {plano.observacoes && (
            <div className="border-t border-line pt-3">
              <h3>Observações internas</h3>
              <p className="muted whitespace-pre-wrap [overflow-wrap:anywhere]">
                {plano.observacoes}
              </p>
            </div>
          )}
        </section>
        <GeracaoCgnatForm plano={id} />
      </div>
      <section className="table-card" aria-label="Histórico de gerações">
        <div className="table-toolbar">
          <h2>Histórico de gerações</h2>
        </div>
        <TabelaGeracoesCgnat geracoes={geracoes} equipe />
        <Paginacao
          pagina={pagina}
          tamanho={tamanhoPaginaCgnat}
          total={total}
          href={(n) => "/cgnat/" + id + "?pagina=" + n}
        />
      </section>
    </div>
  );
}
