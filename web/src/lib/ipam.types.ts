export type StatusSubrede = "A" | "C" | "R" | "D";
export type StatusEndereco = Exclude<StatusSubrede, "C">;

export type LotePhpIpam = {
  blocos: { prefixo: string; descricao: string; vlan: number | null }[];
  vlans: { numero: number; nome: string }[];
  enderecos: {
    prefixo: string;
    endereco: string;
    hostname: string;
    descricao: string;
    estado: StatusEndereco;
    mac: string | null;
    responsavel: string;
    observacoes: string;
  }[];
};

export type ResumoImportacaoIpam = {
  blocosNovos: number;
  blocosExistentes: number;
  enderecosNovos: number;
  enderecosExistentes: number;
  vlansNovas: number;
  vlansExistentes: number;
};

type InventarioBase = { id: string; cliente_id: string; nome: string };
export type SecaoIpam = InventarioBase & { descricao: string; ordem: number };
export type Vrf = InventarioBase & {
  descricao: string;
  route_distinguisher: string;
};
export type Vlan = InventarioBase & {
  numero: number;
  equipamento_id: string | null;
  interface: string;
};

export type DadosSubrede = {
  cliente_id: string;
  secao_id: string | null;
  vrf_id: string | null;
  rede_pai_id: string | null;
  prefixo: string;
  descricao: string;
  status: StatusSubrede;
  gateway: string | null;
  vlan_id: string | null;
  equipamento_id: string | null;
  interface: string;
  localizacao: string;
  observacoes: string;
};
export type Subrede = DadosSubrede & { id: string; criado_em: string | null };

export type DadosEndereco = {
  endereco: string;
  hostname: string;
  descricao: string;
  status: StatusEndereco;
  mac_address: string | null;
  responsavel: string;
  observacoes: string;
};
export type EnderecoIp = DadosEndereco & {
  id: string;
  cliente_id: string;
  subrede_id: string;
};
export type EntradaHistoricoIpam = {
  id: string;
  cliente_id: string;
  subrede_id: string;
  usuario_id: string | null;
  acao: "CREATE" | "UPDATE" | "SPLIT";
  objeto_tipo: "subrede" | "endereco";
  objeto_id: string;
  resumo: string;
  detalhes: {
    prefixos?: string[];
    prefixo?: string;
    endereco?: string;
    status?: string;
  };
  criado_em: string;
};
export type UtilizacaoIpam = {
  total: string;
  utilizaveis: string;
  em_uso: number;
  ocupados: string;
  livres: string;
  proximo_ip: string | null;
};
export type CelulaIpam = {
  endereco: string;
  estado: StatusEndereco | "S" | "X" | "L";
  rotulo: string;
};
export type LinhaIpam = Pick<
  Subrede,
  "id" | "cliente_id" | "prefixo" | "descricao" | "status"
> & {
  cliente: string;
  secao: string | null;
  vrf: string | null;
  nivel: number;
};
export type FiltroIpam = {
  p_busca?: string;
  p_cliente?: string;
  p_secao?: string;
  p_vrf?: string;
  p_vrf_padrao?: boolean;
  p_familia?: number;
  p_status?: StatusSubrede;
};

export type LinhaPainelIpam = LinhaIpam & {
  pai: string | null;
  vlan: number | null;
  utilizaveis: string;
  ocupados: string;
  livres: string;
  lacuna: string | null;
  total_linhas: number;
};
export type MetricasIpam = {
  ativos: number;
  serie: number[];
  ptp: number;
  total_v4: string;
  ocupados_v4: string;
  total_v6: string;
  ocupados_v6: string;
};

type TabelaInventario<Row extends InventarioBase> = {
  Row: Row;
  Insert: Omit<Row, "id">;
  Update: Partial<Omit<Row, "id" | "cliente_id">>;
  Relationships: [];
};
type TabelaConsulta<Row> = {
  Row: Row;
  Insert: never;
  Update: never;
  Relationships: [];
};
export type TabelasIpam = {
  secoes_ipam: TabelaInventario<SecaoIpam>;
  vrfs: TabelaInventario<Vrf>;
  vlans: TabelaInventario<Vlan>;
  subredes: TabelaConsulta<Subrede>;
  enderecos_ip: TabelaConsulta<EnderecoIp>;
  historico_ipam: TabelaConsulta<EntradaHistoricoIpam>;
};
type ArgsDivisao = { p_id: string; p_mascara: number; p_quantidade: number };
export type FuncoesIpam = {
  ipam_painel_listar: {
    Args: FiltroIpam & {
      p_uso?: "ptp" | "ocupados" | "livres";
      p_mapeavel?: boolean;
      p_inicio: number;
      p_tamanho: number;
    };
    Returns: LinhaPainelIpam[];
  };
  ipam_painel_metricas: {
    Args: Omit<FiltroIpam, "p_status">;
    Returns: MetricasIpam[];
  };
  ipam_criar_bloco: {
    Args: { p_dados: Partial<DadosSubrede>; p_fatiar: boolean };
    Returns: string;
  };
  ipam_arquivar: { Args: { p_id: string }; Returns: undefined };
  ipam_listar: { Args: FiltroIpam; Returns: LinhaIpam[] };
  ipam_utilizacao: { Args: { p_id: string }; Returns: UtilizacaoIpam[] };
  ipam_mapa: { Args: { p_id: string }; Returns: CelulaIpam[] };
  ipam_previa: { Args: ArgsDivisao; Returns: string[] };
  ipam_subdividir: {
    Args: ArgsDivisao & { p_descricao?: string };
    Returns: string[];
  };
  ipam_importar_phpipam: {
    Args: {
      p_cliente: string;
      p_lote: LotePhpIpam;
      p_confirmar?: boolean;
      p_esperado?: ResumoImportacaoIpam;
    };
    Returns: ResumoImportacaoIpam;
  };
  ipam_salvar_subrede: {
    Args: { p_dados: DadosSubrede; p_id?: string };
    Returns: string;
  };
  ipam_salvar_endereco: {
    Args: { p_subrede: string; p_dados: DadosEndereco; p_id?: string };
    Returns: string;
  };
  ipam_vlan_lote: {
    Args: {
      p_cliente: string;
      p_inicio: number;
      p_fim: number;
      p_nome: string;
      p_equipamento?: string;
    };
    Returns: number;
  };
};
