import { Eye } from "lucide-react";
import Link from "next/link";
import { legendaMapa } from "@/lib/ipam";
import type { CelulaIpam, LinhaPainelIpam } from "@/lib/ipam.types";

export function MapaIpam({
  redes,
  bloco,
  enderecos,
  base,
  detalhe,
}: {
  redes: LinhaPainelIpam[];
  bloco: string;
  enderecos: CelulaIpam[];
  base: URLSearchParams;
  detalhe: string;
}) {
  if (!redes.length)
    return (
      <div className="empty">
        <h2>Nenhum bloco pode ser exibido no mapa</h2>
        <p>
          O mapa aceita blocos com até 1.024 endereços. Use Árvore ou Lista para
          os demais.
        </p>
      </div>
    );

  return (
    <section className="ipam-painel-mapa" aria-label="Mapa de endereços IP">
      <header className="ipam-mapa-cabecalho">
        <form action="/ipam" className="flex flex-wrap items-end gap-2">
          {[...base]
            .filter(([key]) => key !== "mapa")
            .map(([key, valor]) => (
              <input key={key} name={key} type="hidden" value={valor} />
            ))}
          <label>
            Bloco do mapa
            <select name="mapa" className="font-mono" defaultValue={bloco}>
              {redes.map((rede) => (
                <option key={rede.id} value={rede.id}>
                  {rede.prefixo} · {rede.cliente}
                </option>
              ))}
            </select>
          </label>
          <button className="secondary">Exibir mapa</button>
        </form>
        <Link className="button secondary" href={detalhe} scroll={false}>
          <Eye size={16} aria-hidden /> Inspecionar
        </Link>
      </header>
      <ul className="ipam-legenda" aria-label="Legenda do mapa">
        {Object.entries(legendaMapa).map(([estado, rotulo]) => (
          <li key={estado}>
            <i data-estado={estado} />
            {rotulo}
          </li>
        ))}
      </ul>
      <ul
        className="ipam-mapa-grade"
        aria-label={enderecos.length + " endereços do bloco"}
      >
        {enderecos.map((item) => (
          <li
            key={item.endereco}
            data-estado={item.estado}
            title={item.endereco + " · " + item.rotulo}
          >
            <span className="sr-only">
              {item.endereco} · {legendaMapa[item.estado]} · {item.rotulo}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
