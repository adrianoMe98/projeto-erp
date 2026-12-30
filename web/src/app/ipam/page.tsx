import {
  Boxes,
  Filter,
  GitFork,
  Grid3X3,
  Import,
  List,
  Network,
  Plus,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { estadosRede, isStatusSubrede, paginacao } from "@/lib/ipam";
import { Paginacao } from "./componentes";
import { listarClientes } from "./dados";
import { carregarInspecao } from "./painel/dados";
import { InspecaoIpam } from "./painel/enderecos";
import { MapaIpam } from "./painel/mapa";
import { CartoesIpam } from "./painel/metricas";
import { NovoBloco } from "./painel/novo-bloco";
import { TabelaIpam } from "./painel/tabela";

const modos = [
  { id: "arvore", nome: "Árvore", Icone: GitFork },
  { id: "lista", nome: "Lista", Icone: List },
  { id: "mapa", nome: "Mapa", Icone: Grid3X3 },
] as const;
const nomesUso = {
  ptp: "Sub-redes PTP",
  ocupados: "Com IPs ocupados",
  livres: "Com IPs livres",
};
const tamanho = 25;

export default async function Ipam({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase, perfil } = await requireAccess();
  const params = await searchParams;
  const staff = perfil.papel !== "cliente";
  const ler = (chave: string) => {
    const valor = params[chave];
    return typeof valor === "string" ? valor.trim() : undefined;
  };
  const busca = ler("q")?.slice(0, 100) ?? "";
  const clienteFiltro = ler("cliente");
  const cliente = staff
    ? isUuid(clienteFiltro)
      ? clienteFiltro
      : undefined
    : (perfil.cliente_id ?? undefined);
  const secaoFiltro = ler("secao");
  const secao = isUuid(secaoFiltro) ? secaoFiltro : undefined;
  const vrfFiltro = ler("vrf");
  const vrf = isUuid(vrfFiltro) ? vrfFiltro : undefined;
  const padrao = vrfFiltro === "padrao";
  const familiaFiltro = ler("familia");
  const familia =
    familiaFiltro === "4" || familiaFiltro === "6"
      ? Number(familiaFiltro)
      : undefined;
  const estadoFiltro = ler("estado");
  const estado = isStatusSubrede(estadoFiltro) ? estadoFiltro : undefined;
  const usoFiltro = ler("uso");
  const uso =
    usoFiltro === "ocupados" || usoFiltro === "livres" || usoFiltro === "ptp"
      ? usoFiltro
      : undefined;
  const visao = modos.find((modo) => modo.id === ler("visao"))?.id ?? "arvore";
  const pagina = paginacao(ler("pagina"));
  const mapa = ler("mapa");
  const mostrarNovo = staff && ler("novo") === "1";
  const inspecionar = ler("inspecionar");
  const filtroIp =
    ler("ips") === "livres"
      ? "livres"
      : ler("ips") === "ocupados"
        ? "ocupados"
        : "todos";
  const buscaIp = ler("qip")?.slice(0, 100) ?? "";
  const paginaIps = paginacao(ler("paginaIps"));

  let secoes = supabase
    .from("secoes_ipam")
    .select("id,nome")
    .order("ordem")
    .order("nome");
  let vrfs = supabase.from("vrfs").select("id,nome").order("nome");
  if (cliente) {
    secoes = secoes.eq("cliente_id", cliente);
    vrfs = vrfs.eq("cliente_id", cliente);
  }
  const filtroRpc = {
    p_busca: busca,
    p_cliente: cliente,
    p_secao: secao,
    p_vrf: vrf,
    p_vrf_padrao: padrao,
    p_familia: familia,
  };
  const [redes, metricas, opcoesSecao, opcoesVrf, clientes, detalhe] =
    await Promise.all([
      supabase.rpc("ipam_painel_listar", {
        ...filtroRpc,
        p_status: estado,
        p_uso: uso,
        p_mapeavel: visao === "mapa",
        p_inicio: (pagina - 1) * tamanho,
        p_tamanho: tamanho,
      }),
      supabase.rpc("ipam_painel_metricas", filtroRpc).single(),
      secoes,
      vrfs,
      staff ? listarClientes(supabase) : [],
      !mostrarNovo && isUuid(inspecionar)
        ? carregarInspecao(supabase, inspecionar, filtroIp, buscaIp, paginaIps)
        : null,
    ]);
  if (redes.error || metricas.error || opcoesSecao.error || opcoesVrf.error) {
    throw new Error("Não foi possível carregar o painel IPAM.");
  }

  const redeMapa =
    visao === "mapa"
      ? (redes.data.find((rede) => rede.id === mapa) ?? redes.data[0])
      : undefined;
  const celulas = redeMapa
    ? await supabase.rpc("ipam_mapa", { p_id: redeMapa.id })
    : undefined;
  if (celulas?.error)
    throw new Error("Não foi possível carregar o mapa do bloco.");
  const secoesDisponiveis = opcoesSecao.data;
  const vrfsDisponiveis = opcoesVrf.data;
  const filtros = {
    q: busca,
    cliente: staff ? cliente : undefined,
    secao,
    vrf: padrao ? "padrao" : vrf,
    familia: familia?.toString(),
    estado,
    uso,
  };
  const base = {
    ...filtros,
    visao: visao === "arvore" ? undefined : visao,
    pagina: pagina > 1 ? String(pagina) : undefined,
    mapa: redeMapa?.id,
  };
  function urlParams(valores: Record<string, string | undefined>) {
    return new URLSearchParams(
      Object.entries(valores).flatMap(([chave, valor]) =>
        valor ? [[chave, valor]] : [],
      ),
    );
  }
  function href(alterar: Record<string, string | undefined> = {}) {
    const query = urlParams({ ...base, ...alterar }).toString();
    return "/ipam" + (query ? "?" + query : "");
  }
  const limpar = href({
    q: undefined,
    cliente: undefined,
    secao: undefined,
    vrf: undefined,
    familia: undefined,
    estado: undefined,
    uso: undefined,
    pagina: undefined,
    mapa: undefined,
  });
  const chips = [
    ["q", busca ? "Busca: " + busca : ""],
    ["cliente", clientes.find((item) => item.id === cliente)?.nome_fantasia],
    [
      "secao",
      secao
        ? "Seção: " +
          (secoesDisponiveis.find((item) => item.id === secao)?.nome ??
            "Selecionada")
        : "",
    ],
    [
      "vrf",
      padrao
        ? "VRF: Tabela padrão"
        : vrf
          ? "VRF: " +
            (vrfsDisponiveis.find((item) => item.id === vrf)?.nome ??
              "Selecionada")
          : "",
    ],
    ["familia", familia ? "IPv" + familia : ""],
    ["estado", estado ? estadosRede[estado] : ""],
    ["uso", uso ? nomesUso[uso] : ""],
  ].filter(([, nome]) => nome);
  const atual = uso ?? (estado === "A" ? "ativos" : undefined);
  const contextoInventario =
    staff && cliente ? "?" + new URLSearchParams({ cliente }) : "";

  return (
    <div className="ipam-painel">
      <div className="page-heading ipam-cabecalho">
        <div className="flex items-start gap-3">
          <span className="ipam-titulo-icone">
            <Network size={23} aria-hidden />
          </span>
          <div>
            <h1>{staff ? "Infraestrutura e IPAM" : "Meus blocos IP"}</h1>
            <p className="muted">
              Gerenciamento de blocos IP, sub-redes e alocações
            </p>
          </div>
        </div>
        {staff && (
          <div className="ipam-acoes">
            {perfil.papel === "admin" && (
              <Link className="button secondary" href="/ipam/importar">
                <Import size={17} aria-hidden /> Importar phpIPAM
              </Link>
            )}
            <Link
              className="button secondary"
              href={"/ipam/inventario" + contextoInventario}
            >
              <Boxes size={17} aria-hidden /> Inventário
            </Link>
            <Link className="button" href={href({ novo: "1" })} scroll={false}>
              <Plus size={18} aria-hidden /> Novo bloco
            </Link>
          </div>
        )}
      </div>
      <CartoesIpam
        dados={metricas.data}
        atual={atual}
        links={{
          ativos: href({
            estado: atual === "ativos" ? undefined : "A",
            uso: undefined,
            pagina: undefined,
          }),
          ocupados: href({
            uso: atual === "ocupados" ? undefined : "ocupados",
            pagina: undefined,
          }),
          livres: href({
            uso: atual === "livres" ? undefined : "livres",
            pagina: undefined,
          }),
          ptp: href({
            uso: atual === "ptp" ? undefined : "ptp",
            pagina: undefined,
          }),
        }}
      />
      <section className="table-card ipam-listagem" aria-label="Blocos IP">
        <form
          key={urlParams(filtros).toString()}
          className="ipam-filtros-painel"
          action="/ipam"
        >
          {base.visao && (
            <input type="hidden" name="visao" value={base.visao} />
          )}
          {uso && <input type="hidden" name="uso" value={uso} />}
          <label className="ipam-busca-label">
            <span>Prefixo, IP ou nome</span>
            <span className="ipam-busca">
              <Search size={16} aria-hidden />
              <input
                type="search"
                name="q"
                defaultValue={busca}
                placeholder="Prefixo, IP ou nome"
                maxLength={100}
              />
            </span>
          </label>
          {staff && (
            <label>
              Cliente
              <select name="cliente" defaultValue={cliente ?? ""}>
                <option value="">Todos</option>
                {clientes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome_fantasia}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Seção
            <select name="secao" defaultValue={secao ?? ""}>
              <option value="">Todas</option>
              {secoesDisponiveis.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            VRF
            <select name="vrf" defaultValue={padrao ? "padrao" : (vrf ?? "")}>
              <option value="">Todas</option>
              <option value="padrao">Tabela padrão</option>
              {vrfsDisponiveis.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            Família
            <select name="familia" defaultValue={familia?.toString() ?? ""}>
              <option value="">Ambas</option>
              <option value="4">IPv4</option>
              <option value="6">IPv6</option>
            </select>
          </label>
          <label>
            Estado
            <select name="estado" defaultValue={estado ?? ""}>
              <option value="">Todos</option>
              {Object.entries(estadosRede).map(([valor, nome]) => (
                <option key={valor} value={valor}>
                  {nome}
                </option>
              ))}
            </select>
          </label>
          <button className="secondary">
            <Filter size={15} aria-hidden /> Filtrar
          </button>
        </form>
        <div className="ipam-filtros-secundarios">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {chips.map(([chave, nome]) => (
              <Link
                className="ipam-chip"
                key={chave}
                aria-label={"Remover filtro " + nome}
                href={href({
                  [chave!]: undefined,
                  pagina: undefined,
                  mapa: undefined,
                })}
                scroll={false}
              >
                {nome}
                <X size={13} aria-hidden />
              </Link>
            ))}
            {chips.length > 0 && (
              <Link className="ipam-limpar" href={limpar} scroll={false}>
                Limpar
              </Link>
            )}
          </div>
          <nav className="ipam-segmentos" aria-label="Visualização dos blocos">
            {modos.map(({ id, nome, Icone }) => (
              <Link
                key={id}
                href={href({
                  visao: id === "arvore" ? undefined : id,
                  pagina: undefined,
                  mapa: undefined,
                })}
                aria-current={visao === id ? "page" : undefined}
                scroll={false}
              >
                <Icone size={15} aria-hidden /> {nome}
              </Link>
            ))}
          </nav>
        </div>
        {visao === "mapa" ? (
          <MapaIpam
            redes={redes.data}
            bloco={redeMapa?.id ?? ""}
            enderecos={celulas?.data ?? []}
            base={urlParams(base)}
            detalhe={href({ inspecionar: redeMapa?.id })}
          />
        ) : redes.data.length ? (
          <TabelaIpam
            redes={redes.data}
            staff={staff}
            arvore={visao === "arvore"}
            base={href()}
          />
        ) : (
          <div className="empty">
            <h2>Nenhum bloco encontrado</h2>
            {chips.length > 0 && <Link href={limpar}>Limpar filtros</Link>}
          </div>
        )}
        <Paginacao
          pagina={pagina}
          tamanho={tamanho}
          total={redes.data[0]?.total_linhas ?? 0}
          href={(numero) => href({ pagina: String(numero), mapa: undefined })}
        />
      </section>
      {mostrarNovo && (
        <NovoBloco
          clientes={clientes}
          clienteInicial={cliente}
          fechar={href()}
        />
      )}
      {detalhe && (
        <InspecaoIpam
          key={detalhe.rede.id}
          id={detalhe.rede.id}
          prefixo={detalhe.rede.prefixo}
          descricao={detalhe.rede.descricao}
          status={detalhe.rede.status}
          vlan={detalhe.vlan}
          utilizacao={detalhe.utilizacao}
          enderecos={detalhe.enderecos}
          enumerado={detalhe.enumerado}
          equipamento={detalhe.equipamento}
          staff={staff}
          fechar={href()}
          pagina={paginaIps}
          total={detalhe.total}
          busca={buscaIp}
          filtro={filtroIp}
        />
      )}
      {inspecionar && !mostrarNovo && !detalhe && (
        <p role="status" className="notice">
          Bloco indisponível.
        </p>
      )}
    </div>
  );
}
