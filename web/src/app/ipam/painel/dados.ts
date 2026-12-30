import "server-only";

import { isIP } from "node:net";
import type { requireAccess } from "@/lib/auth";
import type { CelulaIpam, EnderecoIp } from "@/lib/ipam.types";
import { legendaMapa } from "@/lib/ipam";

type Banco = Awaited<ReturnType<typeof requireAccess>>["supabase"];

function registroComoCelula(
  registro: Pick<EnderecoIp, "endereco" | "hostname" | "descricao" | "status">,
): CelulaIpam {
  return {
    endereco: registro.endereco,
    rotulo:
      registro.hostname || registro.descricao || legendaMapa[registro.status],
    estado: registro.status,
  };
}

export async function carregarInspecao(
  supabase: Banco,
  id: string,
  filtro: string,
  busca: string,
  pagina: number,
) {
  const bloco = await supabase
    .from("subredes")
    .select("id,prefixo,descricao,status,vlan_id,equipamento_id")
    .eq("id", id)
    .maybeSingle();
  if (bloco.error) throw new Error("Não foi possível consultar o bloco.");
  if (!bloco.data) return null;
  const rede = bloco.data;
  const [uso, mapa, vlan, equipamento] = await Promise.all([
    supabase.rpc("ipam_utilizacao", { p_id: id }).single(),
    supabase.rpc("ipam_mapa", { p_id: id }),
    rede.vlan_id
      ? supabase
          .from("vlans")
          .select("numero")
          .eq("id", rede.vlan_id)
          .maybeSingle()
      : null,
    rede.equipamento_id
      ? supabase
          .from("equipamentos")
          .select("nome")
          .eq("id", rede.equipamento_id)
          .maybeSingle()
      : null,
  ]);
  if (uso.error || mapa.error || vlan?.error || equipamento?.error)
    throw new Error("Não foi possível carregar os detalhes do bloco.");
  const base = {
    rede,
    utilizacao: uso.data,
    vlan: vlan?.data?.numero ?? null,
    equipamento: equipamento?.data?.nome,
  };
  if (mapa.data.length)
    return {
      ...base,
      enderecos: mapa.data,
      enumerado: true,
      total: mapa.data.length,
    };

  if (filtro === "livres")
    return { ...base, enderecos: [], enumerado: false, total: 0 };
  const inicio = (pagina - 1) * 20;
  let consulta = supabase
    .from("enderecos_ip")
    .select("endereco,hostname,descricao,status", { count: "exact" })
    .eq("subrede_id", id);
  if (isIP(busca)) {
    consulta = consulta.eq("endereco", busca);
  } else if (busca) {
    // Aspas protegem a sintaxe do filtro PostgREST quando o hostname contém delimitadores.
    const literal = busca.replace(/[\\"]/g, "\\$&").replace(/[%_]/g, "\\$&");
    consulta = consulta.or(
      'hostname.ilike."%' + literal + '%",descricao.ilike."%' + literal + '%"',
    );
  }
  const { data, error, count } = await consulta
    .order("endereco")
    .range(inicio, inicio + 19);
  if (error)
    throw new Error("Não foi possível consultar os endereços cadastrados.");
  return {
    ...base,
    enderecos: data.map(registroComoCelula),
    enumerado: false,
    total: count ?? 0,
  };
}
