import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { formatoDataHora } from "@/lib/chamados";
import {
  estadosEndereco,
  estadosRede,
  formatarQuantidade,
  legendaMapa,
  paginacao,
} from "@/lib/ipam";
import { Paginacao } from "../componentes";
import { buscarBloco } from "../dados";

export default async function DetalheIpam({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pagina?: string; filhos?: string }>;
}) {
  const { supabase, perfil } = await requireAccess();
  const { id } = await params;
  const consulta = await searchParams;
  const pagina = paginacao(consulta.pagina);
  const paginaFilhos = paginacao(consulta.filhos);
  const tamanho = 30;
  const tamanhoFilhos = 25;
  const rede = await buscarBloco(supabase, id);
  const staff = perfil.papel !== "cliente";
  const [
    uso,
    mapa,
    enderecos,
    filhos,
    historico,
    cliente,
    pai,
    secao,
    vrf,
    equipamento,
    vlan,
  ] = await Promise.all([
    supabase.rpc("ipam_utilizacao", { p_id: id }).single(),
    supabase.rpc("ipam_mapa", { p_id: id }),
    supabase
      .from("enderecos_ip")
      .select("*", { count: "exact" })
      .eq("subrede_id", id)
      .order("endereco")
      .range((pagina - 1) * tamanho, pagina * tamanho - 1),
    supabase
      .from("subredes")
      .select("id,prefixo,descricao,status", { count: "exact" })
      .eq("rede_pai_id", id)
      .order("prefixo")
      .range(
        (paginaFilhos - 1) * tamanhoFilhos,
        paginaFilhos * tamanhoFilhos - 1,
      ),
    staff
      ? supabase
          .from("historico_ipam")
          .select("*")
          .eq("subrede_id", id)
          .order("criado_em", { ascending: false })
          .limit(30)
      : null,
    supabase
      .from("clientes")
      .select("nome_fantasia")
      .eq("id", rede.cliente_id)
      .single(),
    rede.rede_pai_id
      ? supabase
          .from("subredes")
          .select("id,prefixo")
          .eq("id", rede.rede_pai_id)
          .maybeSingle()
      : null,
    rede.secao_id
      ? supabase
          .from("secoes_ipam")
          .select("nome")
          .eq("id", rede.secao_id)
          .maybeSingle()
      : null,
    rede.vrf_id
      ? supabase.from("vrfs").select("nome").eq("id", rede.vrf_id).maybeSingle()
      : null,
    rede.equipamento_id
      ? supabase
          .from("equipamentos")
          .select("nome")
          .eq("id", rede.equipamento_id)
          .maybeSingle()
      : null,
    rede.vlan_id
      ? supabase
          .from("vlans")
          .select("numero,nome")
          .eq("id", rede.vlan_id)
          .maybeSingle()
      : null,
  ]);
  if (
    uso.error ||
    mapa.error ||
    enderecos.error ||
    filhos.error ||
    historico?.error ||
    cliente.error ||
    pai?.error ||
    secao?.error ||
    vrf?.error ||
    equipamento?.error ||
    vlan?.error
  )
    throw new Error("Não foi possível carregar os dados do bloco.");
  const podeSubdividir = uso.data.total !== "1";
  const detalhe = "/ipam/" + id;
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href={pai?.data ? "/ipam/" + pai.data.id : "/ipam"}>
            ← {pai?.data ? <code>{pai.data.prefixo}</code> : "IPAM"}
          </Link>
          <h1 className="ipam-prefixo">{rede.prefixo}</h1>
          <p className="muted">
            {cliente.data.nome_fantasia} · {secao?.data?.nome ?? "Sem seção"} ·{" "}
            {vrf?.data?.nome ?? "Tabela padrão"}
          </p>
        </div>
        {staff && (
          <div className="ipam-acoes">
            <Link
              className="button secondary"
              href={"/ipam/bloco?editar=" + id}
            >
              Editar bloco
            </Link>
            {podeSubdividir && (
              <Link className="button secondary" href={"/ipam/bloco?pai=" + id}>
                Novo bloco filho
              </Link>
            )}
            {podeSubdividir && (
              <Link className="button secondary" href={detalhe + "/subdividir"}>
                Subdividir
              </Link>
            )}
            {rede.status !== "C" && (
              <Link className="button" href={detalhe + "/enderecos"}>
                + Endereço IP
              </Link>
            )}
          </div>
        )}
      </div>
      <dl className="ipam-metricas">
        {[
          ["Utilizáveis", uso.data.utilizaveis],
          ["Em uso direto", uso.data.em_uso],
          ["Ocupados ou reservados", uso.data.ocupados],
          ["Livres", uso.data.livres],
        ].map(([nome, valor]) => (
          <div key={nome}>
            <dt>{nome}</dt>
            <dd>{formatarQuantidade(valor)}</dd>
          </div>
        ))}
        <div>
          <dt>Próximo IP livre</dt>
          <dd className="ipam-prefixo">{uso.data.proximo_ip || "Esgotado"}</dd>
        </div>
      </dl>
      <div className="ipam-secoes">
        <section className="form-card">
          <h2>Dados do bloco</h2>
          {rede.descricao && <p className="ipam-texto">{rede.descricao}</p>}
          <dl className="ipam-definicoes">
            <div>
              <dt>Estado</dt>
              <dd>{estadosRede[rede.status]}</dd>
            </div>
            {rede.gateway && (
              <div>
                <dt>Gateway</dt>
                <dd className="font-mono">{rede.gateway}</dd>
              </div>
            )}
            {vlan?.data && (
              <div>
                <dt>VLAN</dt>
                <dd>
                  {vlan.data.numero} · {vlan.data.nome}
                </dd>
              </div>
            )}
            {equipamento?.data && (
              <div>
                <dt>Equipamento</dt>
                <dd>{equipamento.data.nome}</dd>
              </div>
            )}
            {rede.interface && (
              <div>
                <dt>Interface</dt>
                <dd>{rede.interface}</dd>
              </div>
            )}
            {rede.localizacao && (
              <div>
                <dt>Localização</dt>
                <dd>{rede.localizacao}</dd>
              </div>
            )}
          </dl>
          {rede.observacoes && (
            <>
              <h3>Observações</h3>
              <p className="ipam-texto">{rede.observacoes}</p>
            </>
          )}
        </section>
        {(!!filhos.count || paginaFilhos > 1) && (
          <section className="table-card" aria-label="Blocos filhos">
            <div className="table-toolbar">
              <h2>Blocos filhos</h2>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Prefixo</th>
                    <th>Descrição</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {filhos.data.map((filho) => (
                    <tr key={filho.id}>
                      <td className="ipam-prefixo">
                        <Link href={"/ipam/" + filho.id}>{filho.prefixo}</Link>
                      </td>
                      <td>{filho.descricao}</td>
                      <td>{estadosRede[filho.status]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Paginacao
              pagina={paginaFilhos}
              tamanho={tamanhoFilhos}
              total={filhos.count ?? 0}
              href={(n) =>
                detalhe +
                "?" +
                new URLSearchParams({
                  filhos: String(n),
                  pagina: String(pagina),
                })
              }
            />
          </section>
        )}
        <section className="form-card" aria-label="Mapa de endereços">
          <h2>Mapa de endereços</h2>
          {mapa.data.length ? (
            <>
              <ul className="ipam-legenda">
                {Object.entries(legendaMapa).map(([estado, nome]) => (
                  <li key={estado}>
                    <i data-estado={estado} aria-hidden="true" />
                    {nome}
                  </li>
                ))}
              </ul>
              <ul className="ipam-mapa">
                {mapa.data.map((celula) => (
                  <li
                    key={celula.endereco}
                    data-estado={celula.estado}
                    title={celula.endereco + " · " + celula.rotulo}
                    aria-label={celula.endereco + " · " + celula.rotulo}
                  />
                ))}
              </ul>
            </>
          ) : (
            <p className="muted">
              O mapa está disponível para blocos de até 1.024 endereços.
            </p>
          )}
        </section>
        <section className="table-card" aria-label="Endereços cadastrados">
          <div className="table-toolbar">
            <h2>Endereços cadastrados</h2>
          </div>
          {enderecos.data.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Endereço</th>
                    <th>Identificação</th>
                    <th>Estado</th>
                    <th>MAC / responsável</th>
                    {staff && <th>Ações</th>}
                  </tr>
                </thead>
                <tbody>
                  {enderecos.data.map((e) => (
                    <tr key={e.id}>
                      <td className="ipam-prefixo">{e.endereco}</td>
                      <td>
                        {e.hostname || e.descricao || "—"}
                        {e.hostname && e.descricao && (
                          <small>{e.descricao}</small>
                        )}
                        {e.observacoes && (
                          <small className="ipam-texto font-mono">
                            {e.observacoes}
                          </small>
                        )}
                      </td>
                      <td>
                        <span
                          className={
                            "badge " + (e.status === "A" ? "green" : "gray")
                          }
                        >
                          {estadosEndereco[e.status]}
                        </span>
                      </td>
                      <td>
                        {e.mac_address ?? "—"}
                        {e.responsavel && <small>{e.responsavel}</small>}
                      </td>
                      {staff && (
                        <td>
                          <Link href={detalhe + "/enderecos?editar=" + e.id}>
                            Editar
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
              <h3>Nenhum endereço cadastrado neste bloco</h3>
            </div>
          )}
          <Paginacao
            pagina={pagina}
            tamanho={tamanho}
            total={enderecos.count ?? 0}
            href={(n) =>
              detalhe +
              "?" +
              new URLSearchParams({
                filhos: String(paginaFilhos),
                pagina: String(n),
              })
            }
          />
        </section>
        {historico?.data && (
          <section className="table-card" aria-label="Histórico do bloco">
            <div className="table-toolbar">
              <h2>Histórico do bloco</h2>
            </div>
            {historico.data.length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Operação</th>
                      <th>Registro</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historico.data.map((evento) => (
                      <tr key={evento.id}>
                        <td>{formatoDataHora(evento.criado_em)}</td>
                        <td>
                          {
                            {
                              CREATE: "Criação",
                              UPDATE: "Alteração",
                              SPLIT: "Subdivisão",
                            }[evento.acao]
                          }
                        </td>
                        <td>
                          {evento.resumo}
                          {evento.detalhes.prefixos && (
                            <small className="ipam-texto font-mono">
                              {evento.detalhes.prefixos.join(", ")}
                            </small>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">
                <h3>Nenhuma operação registrada</h3>
              </div>
            )}
          </section>
        )}
      </div>
    </>
  );
}
