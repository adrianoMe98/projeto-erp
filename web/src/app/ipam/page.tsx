import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { estadosRede, isStatusSubrede, paginacao } from "@/lib/ipam";
import { Paginacao } from "./componentes";
import { listarClientes } from "./dados";

export default async function Ipam({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    cliente?: string;
    secao?: string;
    vrf?: string;
    familia?: string;
    estado?: string;
    pagina?: string;
  }>;
}) {
  const { supabase, perfil } = await requireAccess();
  const filtros = await searchParams;
  const staff = perfil.papel !== "cliente";
  const busca =
    typeof filtros.q === "string" ? filtros.q.trim().slice(0, 100) : "";
  const cliente = staff
    ? isUuid(filtros.cliente)
      ? filtros.cliente
      : undefined
    : (perfil.cliente_id ?? undefined);
  const secao = isUuid(filtros.secao) ? filtros.secao : undefined;
  const vrf = isUuid(filtros.vrf) ? filtros.vrf : undefined;
  const padrao = filtros.vrf === "padrao";
  const familia =
    filtros.familia === "4" || filtros.familia === "6"
      ? Number(filtros.familia)
      : undefined;
  const estado = isStatusSubrede(filtros.estado) ? filtros.estado : undefined;
  const pagina = paginacao(filtros.pagina);
  const tamanho = 25;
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
  const [redes, opcoesSecao, opcoesVrf, clientes] = await Promise.all([
    supabase
      .rpc(
        "ipam_listar",
        {
          p_busca: busca,
          p_cliente: cliente,
          p_secao: secao,
          p_vrf: vrf,
          p_vrf_padrao: padrao,
          p_familia: familia,
          p_status: estado,
        },
        { count: "exact" },
      )
      .range((pagina - 1) * tamanho, pagina * tamanho - 1),
    secoes,
    vrfs,
    staff ? listarClientes(supabase) : [],
  ]);
  if (redes.error || opcoesSecao.error || opcoesVrf.error)
    throw new Error("Não foi possível listar os blocos IP.");

  const contexto = cliente ? "?cliente=" + cliente : "";
  const href = (numero: number) =>
    "/ipam?" +
    new URLSearchParams({
      q: busca,
      cliente: cliente ?? "",
      secao: secao ?? "",
      vrf: padrao ? "padrao" : (vrf ?? ""),
      familia: familia?.toString() ?? "",
      estado: estado ?? "",
      pagina: String(numero),
    });
  return (
    <>
      <div className="page-heading">
        <h1>{staff ? "Infraestrutura e IPAM" : "Meus blocos IP"}</h1>
        {staff && (
          <div className="ipam-acoes">
            <Link
              className="button secondary"
              href={"/ipam/inventario" + contexto}
            >
              Inventário
            </Link>
            <Link className="button" href={"/ipam/bloco" + contexto}>
              + Novo bloco
            </Link>
          </div>
        )}
      </div>
      <section className="table-card" aria-label="Blocos IP">
        <form className="ipam-filtros">
          <label>
            Prefixo, IP ou nome
            <input
              type="search"
              name="q"
              defaultValue={busca}
              placeholder="Buscar na rede…"
              maxLength={100}
            />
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
              {opcoesSecao.data.map((item) => (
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
              {opcoesVrf.data.map((item) => (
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
          <button className="secondary">Filtrar</button>
        </form>
        {redes.data.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Prefixo</th>
                  {staff && <th>Cliente</th>}
                  <th>Seção / VRF</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {redes.data.map((rede) => (
                  <tr key={rede.id}>
                    <td>
                      <div
                        className="ipam-prefixo"
                        style={{
                          paddingInlineStart: Math.min(rede.nivel, 12) * 14,
                        }}
                      >
                        <Link href={"/ipam/" + rede.id}>
                          {rede.nivel > 0 && <span aria-hidden="true">↳ </span>}
                          {rede.prefixo}
                        </Link>
                        {rede.descricao && <small>{rede.descricao}</small>}
                      </div>
                    </td>
                    {staff && <td>{rede.cliente}</td>}
                    <td>
                      {rede.secao || "Sem seção"}
                      <small>{rede.vrf || "Tabela padrão"}</small>
                    </td>
                    <td>
                      <span
                        className={
                          "badge " + (rede.status === "A" ? "green" : "gray")
                        }
                      >
                        {estadosRede[rede.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <h2>Nenhum bloco encontrado</h2>
          </div>
        )}
        <Paginacao
          pagina={pagina}
          tamanho={tamanho}
          total={redes.count ?? 0}
          href={href}
        />
      </section>
    </>
  );
}
