import type { FuncoesPix, StatusPix, TabelasPix } from "./pix.types";
import type { DestinoCgnat, FuncoesCgnat, TabelasCgnat } from "./cgnat.types";
import type {
  FuncoesIpam,
  StatusEndereco,
  StatusSubrede,
  TabelasIpam,
} from "./ipam.types";
import type {
  FormaPagamento,
  FuncoesFinanceiro,
  LinhaCarteira,
  StatusPagamento,
  TabelasFinanceiro,
} from "./financeiro.types";

export type Papel = "admin" | "operador" | "cliente";
export type Cliente = {
  id: string;
  nome_fantasia: string;
  razao_social: string;
  cnpj: string | null;
  endereco: string;
  contato_principal: string;
  email: string;
  telefone: string;
  franquia_horas: number;
  ativo: boolean;
  created_at: string;
  updated_at: string;
};
export type ClienteInput = Omit<
  Cliente,
  "id" | "created_at" | "updated_at" | "franquia_horas" | "endereco"
> & { franquia_horas?: number; endereco?: string };
export type Perfil = {
  id: string;
  nome: string;
  papel: Papel;
  ativo: boolean;
  cliente_id: string | null;
};
export type UsuarioErp = {
  id: string;
  email: string;
  nome: string | null;
  papel: Papel | null;
  cliente_id: string | null;
  ativo: boolean | null;
  total: number;
};
export type StatusChamado = "A" | "E" | "G" | "C" | "X";
export type TipoEquipamento = "R" | "S" | "O" | "V";
export type Chamado = {
  id: string;
  cliente_id: string;
  titulo: string;
  descricao: string;
  equipamento_id: string | null;
  status: StatusChamado;
  tempo_acumulado_segundos: number;
  hora_inicio_cronometro: string | null;
  created_at: string;
  updated_at: string;
};
export type Equipamento = {
  id: string;
  cliente_id: string;
  nome: string;
  tipo: TipoEquipamento;
  ip_gerencia: string | null;
  ativo: boolean;
};
export type Apontamento = {
  id: string;
  chamado_id: string;
  data: string;
  descricao_atividade: string;
  tempo_gasto: number;
  origem: "manual" | "cronometro";
};
export type SaldoHoras = {
  franquia: number;
  consumidas: number;
  saldo: number;
};

type NovoChamado = Pick<Chamado, "cliente_id" | "titulo" | "descricao"> & {
  equipamento_id?: string | null;
};
export type Database = {
  public: {
    Tables: {
      clientes: {
        Row: Cliente;
        Insert: ClienteInput & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<ClienteInput>;
        Relationships: [];
      };
      perfis: {
        Row: Perfil;
        Insert: Omit<Perfil, "ativo"> & { ativo?: boolean };
        Update: Partial<Perfil>;
        Relationships: [];
      };
      chamados: {
        Row: Chamado;
        Insert: NovoChamado;
        Update: Partial<
          Pick<Chamado, "titulo" | "descricao" | "status" | "equipamento_id">
        >;
        Relationships: [
          {
            foreignKeyName: "chamados_cliente_id_fkey";
            columns: ["cliente_id"];
            isOneToOne: false;
            referencedRelation: "clientes";
            referencedColumns: ["id"];
          },
        ];
      };
      equipamentos: {
        Row: Equipamento;
        Insert: Pick<
          Equipamento,
          "cliente_id" | "nome" | "tipo" | "ip_gerencia"
        >;
        Update: Partial<
          Pick<Equipamento, "nome" | "tipo" | "ip_gerencia" | "ativo">
        >;
        Relationships: [];
      };
      apontamentos: {
        Row: Apontamento;
        Insert: Pick<
          Apontamento,
          "chamado_id" | "descricao_atividade" | "tempo_gasto"
        >;
        Update: never;
        Relationships: [];
      };
    } & TabelasIpam &
      TabelasFinanceiro &
      TabelasCgnat &
      TabelasPix;
    Views: {
      financeiro_carteira: { Row: LinhaCarteira; Relationships: [] };
    };
    Functions: {
      erp_pre_cadastrar_clientes: {
        Args: { p_registros: { nome_fantasia: string; endereco: string }[] };
        Returns: { inseridos: number; existentes: number };
      };
      monitoramento_abrir_chamado: {
        Args: {
          p_equipamento: string;
          p_fingerprint: string;
          p_inicio: string;
          p_alerta: string;
        };
        Returns: boolean;
      };
      erp_usuarios: {
        Args: {
          p_busca?: string;
          p_id?: string;
          p_inicio?: number;
          p_limite?: number;
        };
        Returns: UsuarioErp[];
      };
      erp_salvar_perfil: {
        Args: {
          p_id: string;
          p_nome: string;
          p_papel: Papel;
          p_cliente?: string;
          p_ativo?: boolean;
        };
        Returns: undefined;
      };
      saldo_horas: {
        Args: { p_cliente_id: string; p_instante?: string };
        Returns: SaldoHoras[];
      };
    } & FuncoesIpam &
      FuncoesFinanceiro &
      FuncoesCgnat &
      FuncoesPix;
    Enums: {
      papel_erp: Papel;
      status_chamado: StatusChamado;
      tipo_equipamento: TipoEquipamento;
      status_subrede: StatusSubrede;
      status_endereco: StatusEndereco;
      forma_pagamento: FormaPagamento;
      status_pagamento: StatusPagamento;
      destino_cgnat: DestinoCgnat;
      status_pix_simulado: StatusPix;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
