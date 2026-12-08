"use client";

import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { estadosRede } from "@/lib/ipam";
import type { LinhaPainelIpam } from "@/lib/ipam.types";
import { arquivarBlocoPainel } from "../actions";
import { MensagensIpam } from "../forms";
import { DialogIpam } from "./dialog";
import { BarraOcupacao, percentual, quantidade } from "./metricas";

export function TagsPrefixo({
  prefixo,
  vlan,
}: {
  prefixo: string;
  vlan: number | null;
}) {
  const ipv6 = prefixo.includes(":");
  return (
    <>
      <span className="ipam-tag ipam-tag-accent">{ipv6 ? "IPv6" : "IPv4"}</span>
      {!ipv6 && /\/(30|31)$/.test(prefixo) && (
        <span className="ipam-tag">PTP</span>
      )}
      {vlan !== null && <span className="ipam-tag">VLAN {vlan}</span>}
    </>
  );
}

function CopiarPrefixo({ prefixo }: { prefixo: string }) {
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 2000);
    return () => clearTimeout(timer);
  }, [feedback]);

  async function copiar() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(prefixo);
      } else {
        const campo = document.createElement("textarea");
        campo.value = prefixo;
        campo.style.position = "fixed";
        campo.style.opacity = "0";
        const foco = document.activeElement as HTMLElement | null;
        document.body.appendChild(campo);
        try {
          campo.select();
          if (!document.execCommand("copy"))
            throw new Error("Cópia indisponível");
        } finally {
          campo.remove();
          foco?.focus();
        }
      }
      setFeedback("Prefixo copiado");
    } catch {
      setFeedback("Falha ao copiar");
    }
  }

  return (
    <>
      <button
        type="button"
        className="icon-button ipam-copiar"
        aria-label={"Copiar " + prefixo}
        title={feedback || "Copiar CIDR"}
        onClick={copiar}
      >
        {feedback === "Prefixo copiado" ? (
          <Check size={14} aria-hidden />
        ) : (
          <Copy size={14} aria-hidden />
        )}
      </button>
      <span className="sr-only" role="status">
        {feedback}
      </span>
    </>
  );
}

function Ocupacao({ rede }: { rede: LinhaPainelIpam }) {
  const taxa = percentual(rede.ocupados, rede.utilizaveis);
  if (
    rede.prefixo.endsWith("/31") &&
    !rede.prefixo.includes(":") &&
    rede.ocupados === "2"
  )
    return (
      <span className="ipam-tag ipam-tag-sky" title="2 de 2 IPs em uso">
        Alocado (PTP)
      </span>
    );
  const legenda =
    quantidade(rede.ocupados) +
    " de " +
    quantidade(rede.utilizaveis) +
    " IPs em uso";
  return (
    <div className="ipam-ocupacao" title={legenda}>
      <strong>{taxa.toLocaleString("pt-BR")}%</strong>
      <BarraOcupacao valor={taxa} rotulo={legenda} />
    </div>
  );
}

function ConfirmarDesativacao({
  rede,
  fechar,
}: {
  rede: LinhaPainelIpam;
  fechar: () => void;
}) {
  const [estado, acao, pendente] = useActionState(
    arquivarBlocoPainel.bind(null, rede.id),
    {},
  );
  return (
    <DialogIpam
      titulo={estado.mensagem ?? "Desativar bloco IP"}
      classe="ipam-confirmar"
      fechar={fechar}
    >
      <p className="muted">
        <code>{rede.prefixo}</code>. As alocações e o histórico do bloco serão
        preservados.
      </p>
      {!estado.mensagem ? (
        <form action={acao}>
          <MensagensIpam estado={estado} />
          <div className="form-footer">
            <button type="button" className="secondary" onClick={fechar}>
              Cancelar
            </button>
            <button className="danger-button" disabled={pendente}>
              {pendente ? "Desativando…" : "Desativar bloco"}
            </button>
          </div>
        </form>
      ) : (
        <div className="form-footer">
          <button className="secondary" onClick={fechar}>
            Fechar
          </button>
        </div>
      )}
    </DialogIpam>
  );
}

export function TabelaIpam({
  redes,
  staff,
  arvore,
  base,
}: {
  redes: LinhaPainelIpam[];
  staff: boolean;
  arvore: boolean;
  base: string;
}) {
  const [interativo, setInterativo] = useState(false);
  useEffect(() => setInterativo(true), []);
  const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set());
  const [desativar, setDesativar] = useState<LinhaPainelIpam>();
  const router = useRouter();
  const anexos = new Map<string, string[]>();
  const porId = new Map(redes.map((rede) => [rede.id, rede]));
  for (const rede of redes) {
    if (rede.pai && porId.has(rede.pai))
      anexos.set(rede.pai, [...(anexos.get(rede.pai) ?? []), rede.id]);
  }

  function inspecionar(id: string) {
    const url = new URL(base, "http://localhost");
    url.searchParams.set("inspecionar", id);
    return url.pathname + url.search;
  }

  function lacuna(rede: LinhaPainelIpam, nivel: number) {
    if (!staff || !rede.lacuna || recolhidos.has(rede.id)) return null;
    const url =
      "/ipam/bloco?" +
      new URLSearchParams({ pai: rede.id, prefixo: rede.lacuna });
    return (
      <tr key={"lacuna-" + rede.id} className="ipam-lacuna">
        <td colSpan={6}>
          <div style={{ marginInlineStart: Math.min(nivel + 1, 8) * 20 }}>
            <span>
              <Plus size={14} aria-hidden />{" "}
              <strong>{quantidade(rede.livres)} IPs livres</strong>
              <span aria-hidden> · </span>
              <code>{rede.lacuna}</code> disponível
            </span>
            <Link href={url}>+ Alocar aqui</Link>
          </div>
        </td>
      </tr>
    );
  }

  function renderizar(rede: LinhaPainelIpam, nivel: number): React.ReactNode[] {
    const filhos = arvore ? (anexos.get(rede.id) ?? []) : [];
    const destino = inspecionar(rede.id);
    const aberto = !recolhidos.has(rede.id);
    const url = "/ipam/" + rede.id;
    return [
      <tr
        key={rede.id}
        className="ipam-linha"
        onClick={(event) => {
          if (
            !(event.target instanceof Element) ||
            event.target.closest("a, button")
          )
            return;
          router.push(destino, { scroll: false });
        }}
      >
        <td>
          <div
            className="ipam-rastro"
            style={{ paddingInlineStart: Math.min(nivel, 8) * 20 }}
            data-filho={nivel > 0}
          >
            {filhos.length > 0 || (arvore && rede.lacuna && staff) ? (
              <button
                type="button"
                className="icon-button ipam-caret"
                disabled={!interativo}
                aria-expanded={aberto}
                aria-label={(aberto ? "Recolher " : "Expandir ") + rede.prefixo}
                onClick={() => {
                  setRecolhidos((anterior) => {
                    const proximo = new Set(anterior);
                    if (proximo.has(rede.id)) proximo.delete(rede.id);
                    else proximo.add(rede.id);
                    return proximo;
                  });
                }}
              >
                {aberto ? (
                  <ChevronDown size={15} aria-hidden />
                ) : (
                  <ChevronRight size={15} aria-hidden />
                )}
              </button>
            ) : (
              <span className="ipam-caret-vazio" aria-hidden>
                {nivel > 0 && "↳"}
              </span>
            )}
            <div className="min-w-0">
              <div className="ipam-prefix-tags">
                <Link className="font-mono" href={destino} scroll={false}>
                  {rede.prefixo}
                </Link>
                <CopiarPrefixo prefixo={rede.prefixo} />
                <TagsPrefixo prefixo={rede.prefixo} vlan={rede.vlan} />
              </div>
              {rede.descricao && <small>{rede.descricao}</small>}
            </div>
          </div>
        </td>
        <td>
          <Ocupacao rede={rede} />
        </td>
        <td>{rede.cliente}</td>
        <td>
          {rede.secao ?? "Sem seção"}
          <small>{rede.vrf ?? "Tabela padrão"}</small>
        </td>
        <td>
          <span
            className={
              "ipam-status " + (rede.status === "A" ? "ipam-status-ativo" : "")
            }
          >
            <i />
            {estadosRede[rede.status]}
          </span>
        </td>
        <td>
          <div className="ipam-botoes-linha">
            {staff && rede.status !== "D" && (
              <Link
                href={url + "/subdividir"}
                className="icon-button"
                aria-label={"Subdividir " + rede.prefixo}
                title="Subdividir"
              >
                <Plus size={17} aria-hidden />
              </Link>
            )}
            <Link
              href={destino}
              scroll={false}
              className="icon-button"
              aria-label={"Inspecionar " + rede.prefixo}
              title="Inspecionar"
            >
              <Eye size={17} aria-hidden />
            </Link>
            {staff && (
              <Link
                href={"/ipam/bloco?editar=" + rede.id}
                className="icon-button"
                aria-label={"Editar " + rede.prefixo}
                title="Editar"
              >
                <Pencil size={15} aria-hidden />
              </Link>
            )}
            {staff && rede.status !== "D" && (
              <button
                type="button"
                className="icon-button ipam-desativar"
                disabled={!interativo}
                aria-label={"Desativar " + rede.prefixo}
                title="Desativar"
                onClick={() => setDesativar(rede)}
              >
                <Trash2 size={16} aria-hidden />
              </button>
            )}
          </div>
        </td>
      </tr>,
      ...(arvore && aberto
        ? filhos.flatMap((id) => {
            const filho = porId.get(id);
            return filho ? renderizar(filho, nivel + 1) : [];
          })
        : []),
      arvore && lacuna(rede, nivel),
    ];
  }

  return (
    <>
      <div className="table-scroll">
        <table className="ipam-tabela">
          <thead>
            <tr>
              <th>Prefixo</th>
              <th>Utilização</th>
              <th>Cliente</th>
              <th>Seção / VRF</th>
              <th>Estado</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {redes
              .filter((rede) => !arvore || !rede.pai || !porId.has(rede.pai))
              .flatMap((rede) => renderizar(rede, 0))}
          </tbody>
        </table>
      </div>
      {desativar && (
        <ConfirmarDesativacao
          rede={desativar}
          fechar={() => setDesativar(undefined)}
        />
      )}
    </>
  );
}
