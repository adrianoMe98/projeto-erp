export type DestinoCgnat = "routeros6" | "routeros7" | "iptables" | "nftables";

export type PlanoCgnatInput = {
  nome: string;
  rede_privada: string;
  rede_publica: string;
  porta_inicial: number;
  porta_final: number;
  portas_por_assinante: number;
  limite_assinantes: number | null;
  interface_saida: string;
  incluir_icmp: boolean;
  ativo: boolean;
  observacoes: string;
};

export type PlanoCgnat = PlanoCgnatInput & {
  id: string;
  cliente_id: string;
  capacidade: number;
  assinantes: number;
  updated_at: string;
  created_at: string;
};

export type MapeamentoCgnat = {
  ip_privado: string;
  ip_publico: string;
  porta_inicial: number;
  porta_final: number;
};

export type GeracaoCgnat = {
  id: string;
  plano_id: string;
  cliente_id: string;
  plano_nome: string;
  cliente_nome: string;
  destino: DestinoCgnat;
  disponivel_cliente: boolean;
  formato: number;
  dados: Pick<
    PlanoCgnat,
    | "rede_privada"
    | "rede_publica"
    | "porta_inicial"
    | "porta_final"
    | "portas_por_assinante"
    | "interface_saida"
    | "incluir_icmp"
    | "assinantes"
  >;
  mapeamentos: MapeamentoCgnat[];
  criado_por: string | null;
  created_at: string;
};

export type TabelasCgnat = {
  cgnat_planos: {
    Row: PlanoCgnat;
    Insert: PlanoCgnatInput & { cliente_id: string };
    Update: Partial<PlanoCgnatInput>;
    Relationships: [
      {
        foreignKeyName: "cgnat_planos_cliente_id_fkey";
        columns: ["cliente_id"];
        isOneToOne: false;
        referencedRelation: "clientes";
        referencedColumns: ["id"];
      },
    ];
  };
  cgnat_geracoes: {
    Row: GeracaoCgnat;
    Insert: never;
    Update: { disponivel_cliente: boolean };
    Relationships: [];
  };
};

export type FuncoesCgnat = {
  cgnat_gerar: {
    Args: {
      p_plano: string;
      p_destinos: DestinoCgnat[];
      p_disponivel?: boolean;
    };
    Returns: string[];
  };
};
