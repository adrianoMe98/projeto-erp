import { Activity, Cable, Layers3, Radio } from "lucide-react";
import Link from "next/link";
import type { MetricasIpam } from "@/lib/ipam.types";

const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const compacto = new Intl.NumberFormat("pt-BR", {
  notation: "scientific",
  maximumFractionDigits: 2,
});

export function percentual(parte: string | bigint, total: string | bigint) {
  const base = BigInt(total);
  return base === 0n
    ? 0
    : Number((BigInt(parte) * 1000n + base / 2n) / base) / 10;
}

export function quantidade(n: string | bigint | number) {
  return BigInt(n).toLocaleString("pt-BR");
}

function compactoSeGrande(n: string | bigint) {
  return BigInt(n) >= 1000000000n ? compacto.format(BigInt(n)) : quantidade(n);
}

export function BarraOcupacao({
  valor,
  rotulo,
}: {
  valor: number;
  rotulo: string;
}) {
  const tom = valor >= 90 ? "critico" : valor >= 76 ? "aviso" : "normal";
  return (
    <div
      className="ipam-barra"
      role="progressbar"
      aria-label={rotulo}
      aria-valuenow={valor}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span data-tom={tom} style={{ width: valor + "%" }} />
    </div>
  );
}

function Evolucao({ serie }: { serie: number[] }) {
  let acumulado = 0;
  const total = serie.reduce((soma, dia) => soma + dia, 0);
  if (serie.length < 2) serie = [0, total];
  const pontos = serie
    .map((dia, posicao) => {
      acumulado += dia;
      return (
        (posicao * 92) / (serie.length - 1) +
        "," +
        (29 - (23 * acumulado) / (total || 1))
      );
    })
    .join(" ");
  return (
    <svg className="ipam-sparkline" viewBox="0 0 94 34" aria-hidden>
      <polyline
        points={pontos}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function CartoesIpam({
  dados,
  atual,
  links,
}: {
  dados: MetricasIpam;
  atual?: string;
  links: { ativos: string; ocupados: string; livres: string; ptp: string };
}) {
  const v4 = percentual(dados.ocupados_v4, dados.total_v4);
  const v6 = percentual(dados.ocupados_v6, dados.total_v6);
  const totalV4 = BigInt(dados.total_v4);
  const ocupadosV4 = BigInt(dados.ocupados_v4);
  const livresV4 = totalV4 > ocupadosV4 ? totalV4 - ocupadosV4 : 0n;
  const totalV6 = BigInt(dados.total_v6);
  const ocupadosV6 = BigInt(dados.ocupados_v6);
  const livresV6 = totalV6 > ocupadosV6 ? totalV6 - ocupadosV6 : 0n;
  const novos = dados.serie.reduce((soma, dia) => soma + dia, 0);

  return (
    <section
      className="ipam-kpis grid grid-cols-2 gap-3 xl:grid-cols-4"
      aria-label="Métricas de IPAM"
    >
      <Link
        className="ipam-kpi"
        href={links.ativos}
        data-selecionado={atual === "ativos"}
      >
        <span className="kpi-rotulo">
          <Layers3 size={16} aria-hidden /> Blocos ativos
        </span>
        <strong>{quantidade(dados.ativos)}</strong>
        <div className="flex justify-between items-end gap-1">
          <span className="kpi-legenda">
            <b className="ipam-crescimento">+{quantidade(novos)}</b> este mês
          </span>
          <Evolucao serie={dados.serie} />
        </div>
      </Link>
      <Link
        className="ipam-kpi"
        href={links.ocupados}
        data-selecionado={atual === "ocupados"}
      >
        <span className="kpi-rotulo">
          <Activity size={16} aria-hidden /> Utilização IPv4 / IPv6
        </span>
        <strong className="kpi-percentual">
          {dados.total_v4 === "0" ? "—" : decimal.format(v4) + "%"}{" "}
          <span>/</span>{" "}
          {dados.total_v6 === "0" ? "—" : decimal.format(v6) + "%"}
        </strong>
        <div className="grid grid-cols-2 gap-2">
          <BarraOcupacao valor={v4} rotulo="Utilização IPv4" />
          <BarraOcupacao valor={v6} rotulo="Utilização IPv6" />
        </div>
        <span
          className="kpi-legenda"
          title={
            quantidade(dados.ocupados_v4) +
            " de " +
            quantidade(dados.total_v4) +
            " IPv4 em uso"
          }
        >
          {compactoSeGrande(dados.ocupados_v4)}/
          {compactoSeGrande(dados.total_v4)} IPv4 em uso
        </span>
      </Link>
      <Link
        className="ipam-kpi"
        href={links.livres}
        data-selecionado={atual === "livres"}
      >
        <span className="kpi-rotulo">
          <Radio size={16} aria-hidden /> IPs disponíveis
        </span>
        {totalV4 > 0n ? (
          <>
            <strong title={quantidade(livresV4) + " IPv4 livres"}>
              {compactoSeGrande(livresV4)}
            </strong>
            <span className="kpi-legenda">
              {decimal.format(percentual(livresV4, totalV4))}% IPv4 disponíveis
            </span>
            {totalV6 > 0n && (
              <span
                className="kpi-legenda"
                title={quantidade(livresV6) + " endereços IPv6 livres"}
              >
                IPv6: {compactoSeGrande(livresV6)} livres
              </span>
            )}
          </>
        ) : totalV6 > 0n ? (
          <>
            <strong title={quantidade(livresV6) + " endereços IPv6 livres"}>
              {compactoSeGrande(livresV6)}
            </strong>
            <span className="kpi-legenda">
              {decimal.format(percentual(livresV6, totalV6))}% IPv6 disponíveis
            </span>
          </>
        ) : (
          <>
            <strong>0</strong>
            <span className="kpi-legenda">Sem capacidade cadastrada</span>
          </>
        )}
      </Link>
      <Link
        className="ipam-kpi"
        href={links.ptp}
        data-selecionado={atual === "ptp"}
      >
        <span className="kpi-rotulo">
          <Cable size={16} aria-hidden /> Sub-redes PTP
        </span>
        <strong>{quantidade(dados.ptp)}</strong>
        <span className="kpi-legenda">IPv4 /31 e /30</span>
      </Link>
    </section>
  );
}
