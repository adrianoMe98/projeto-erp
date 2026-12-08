"use client";

import { ExternalLink, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { calcularCidr } from "@/lib/cidr";
import { legendaMapa } from "@/lib/ipam";
import type {
  CelulaIpam,
  StatusSubrede,
  UtilizacaoIpam,
} from "@/lib/ipam.types";
import { DialogIpam } from "./dialog";
import { quantidade } from "./metricas";
import { TagsPrefixo } from "./tabela";

const filtros = [
  ["todos", "Todos"],
  ["ocupados", "Em uso"],
  ["livres", "Livres"],
] as const;

export function InspecaoIpam({
  id,
  prefixo,
  descricao,
  status,
  vlan,
  utilizacao,
  enderecos,
  enumerado,
  equipamento,
  staff,
  fechar,
  pagina,
  total,
  busca,
  filtro,
}: {
  id: string;
  prefixo: string;
  descricao: string;
  status: StatusSubrede;
  vlan: number | null;
  utilizacao: UtilizacaoIpam;
  enderecos: CelulaIpam[];
  enumerado: boolean;
  equipamento?: string;
  staff: boolean;
  fechar: string;
  pagina: number;
  total: number;
  busca: string;
  filtro: string;
}) {
  const router = useRouter();
  const [termo, setTermo] = useState(busca);
  const [aba, setAba] = useState(filtro);
  const [listaPagina, setListaPagina] = useState(1);
  const calculo = calcularCidr(prefixo);
  const apto = staff && status !== "C" && status !== "D";
  const urlBloco = "/ipam/" + id;
  const tamanho = 20;
  const filtrados = enumerado
    ? enderecos.filter((item) => {
        if (aba === "ocupados" && (item.estado === "L" || item.estado === "X"))
          return false;
        if (aba === "livres" && item.estado !== "L") return false;
        return [item.endereco, item.rotulo, equipamento ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(termo.trim().toLowerCase());
      })
    : enderecos;
  const linhas = enumerado
    ? filtrados.slice((listaPagina - 1) * tamanho, listaPagina * tamanho)
    : filtrados;
  const atual = enumerado ? listaPagina : pagina;
  const quantidadeLinhas = enumerado ? filtrados.length : total;
  function reservar(ip: string) {
    return urlBloco + "/enderecos?" + new URLSearchParams({ ip, estado: "R" });
  }
  function navegar(filtroNovo: string, buscaNova: string, numero: number) {
    const url = new URL(fechar, "http://localhost");
    url.searchParams.set("inspecionar", id);
    if (filtroNovo !== "todos") url.searchParams.set("ips", filtroNovo);
    if (buscaNova.trim()) url.searchParams.set("qip", buscaNova.trim());
    if (numero > 1) url.searchParams.set("paginaIps", String(numero));
    router.replace(url.pathname + url.search, { scroll: false });
  }

  return (
    <DialogIpam
      titulo={
        <>
          Detalhes do bloco <code>{prefixo}</code>
        </>
      }
      classe="ipam-gaveta"
      fechar={() => router.replace(fechar, { scroll: false })}
    >
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <TagsPrefixo prefixo={prefixo} vlan={vlan} />
        {descricao && <span className="ipam-tag">{descricao}</span>}
      </div>
      <dl className="ipam-dados-tecnicos grid grid-cols-2 gap-2">
        {[
          ["Rede", calculo?.rede],
          ["Broadcast", calculo?.broadcast],
          ["Máscara", calculo?.mascara],
          ["Livres", quantidade(utilizacao.livres)],
        ].map(([nome, valor]) => (
          <div key={nome}>
            <dt>{nome}</dt>
            <dd>{valor ?? "—"}</dd>
          </div>
        ))}
      </dl>
      <div className="ipam-enderecos-toolbar">
        <div className="ipam-segmentos" aria-label="Estado dos endereços">
          {filtros.map(([idAba, rotulo]) => (
            <button
              type="button"
              key={idAba}
              className="icon-button"
              aria-pressed={aba === idAba}
              onClick={() => {
                setAba(idAba);
                setListaPagina(1);
                if (!enumerado) navegar(idAba, termo, 1);
              }}
            >
              {rotulo}
            </button>
          ))}
        </div>
        <form
          className="ipam-busca-enderecos"
          onSubmit={(event) => {
            event.preventDefault();
            if (!enumerado) navegar(aba, termo, 1);
          }}
        >
          <label className="ipam-busca">
            <span className="sr-only">Buscar endereços</span>
            <Search size={15} aria-hidden />
            <input
              type="search"
              value={termo}
              maxLength={100}
              placeholder="IP ou hostname"
              onChange={(event) => {
                setTermo(event.target.value);
                setListaPagina(1);
                if (!enumerado && !event.target.value) navegar(aba, "", 1);
              }}
            />
          </label>
          {!enumerado && (
            <button className="secondary" type="submit">
              Buscar
            </button>
          )}
        </form>
      </div>
      {!enumerado && (
        <p className="ipam-mensagem muted">
          O tamanho deste bloco permite consultar os IPs cadastrados e o próximo
          IP livre.
          {apto && utilizacao.proximo_ip && (
            <Link href={reservar(utilizacao.proximo_ip)}>
              {" "}
              Reservar o próximo
            </Link>
          )}
        </p>
      )}
      <div className="table-scroll">
        <table className="ipam-tabela ipam-tabela-enderecos">
          <thead>
            <tr>
              <th>Endereço IP</th>
              <th>Hostname / equipamento</th>
              <th>Estado</th>
              {apto && <th>Ações</th>}
            </tr>
          </thead>
          <tbody>
            {linhas.map((item) => (
              <tr key={item.endereco}>
                <td>
                  <code>{item.endereco}</code>
                </td>
                <td>
                  {item.estado === "L" || item.estado === "X"
                    ? "—"
                    : item.rotulo || equipamento || "—"}
                </td>
                <td>
                  <span
                    className={
                      "ipam-status " +
                      (item.estado === "A" ? "ipam-status-ativo" : "")
                    }
                    title={item.estado === "X" ? item.rotulo : undefined}
                  >
                    <i />
                    {item.estado === "X"
                      ? item.rotulo
                      : legendaMapa[item.estado]}
                  </span>
                </td>
                {apto && (
                  <td>
                    {item.estado === "L" && (
                      <Link
                        className="ipam-reservar"
                        href={reservar(item.endereco)}
                        aria-label={"Reservar " + item.endereco}
                      >
                        <Plus size={14} aria-hidden /> Reservar
                      </Link>
                    )}
                  </td>
                )}
              </tr>
            ))}
            {!linhas.length && (
              <tr>
                <td colSpan={apto ? 4 : 3} className="muted">
                  Nenhum endereço encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {quantidadeLinhas > tamanho && (
        <nav className="pagination" aria-label="Páginas de endereços">
          <span>
            Página {atual} · {quantidadeLinhas} endereços
          </span>
          <div>
            {atual > 1 && (
              <button
                className="text-button"
                onClick={() =>
                  enumerado
                    ? setListaPagina(atual - 1)
                    : navegar(aba, termo, atual - 1)
                }
              >
                ← Anterior
              </button>
            )}
            {atual * tamanho < quantidadeLinhas && (
              <button
                className="text-button"
                onClick={() =>
                  enumerado
                    ? setListaPagina(atual + 1)
                    : navegar(aba, termo, atual + 1)
                }
              >
                Próxima →
              </button>
            )}
          </div>
        </nav>
      )}
      <div className="form-footer">
        <Link className="button secondary" href={urlBloco}>
          Ver bloco e histórico <ExternalLink size={15} aria-hidden />
        </Link>
      </div>
    </DialogIpam>
  );
}
