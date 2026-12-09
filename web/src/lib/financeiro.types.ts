export type FormaPagamento = "PIX" | "BOL" | "TRA";
export type StatusPagamento = "A" | "T" | "P";
export type EstadoCarteira = "a_vencer" | "vence_hoje" | "atrasado" | "pago";
export type LinhaCarteira = {
  id: string;
  cliente_id: string;
  nome_fantasia: string;
  cliente_ativo: boolean;
  referencia: string;
  valor: number;
  data_vencimento: string;
  data_pagamento: string | null;
  mes: string;
  recorrente: boolean;
  forma_pagamento: FormaPagamento | null;
  whatsapp_cobranca: string | null;
  estado: EstadoCarteira;
};

export type ResumoFinanceiro = {
  valor_mensalidade: number;
  dia_vencimento: number;
  forma_pagamento: FormaPagamento;
};
export type PerfilFinanceiro = ResumoFinanceiro & {
  cliente_id: string;
  observacoes: string;
  recorrencia_inicio: string | null;
  whatsapp_cobranca: string | null;
};
export type DadosContratuais = {
  cliente_id: string;
  endereco: string;
  nacionalidade: string;
  estado_civil: string;
  rg: string;
  cpf: string;
};
export type Pagamento = {
  id: string;
  cliente_id: string;
  referencia: string;
  valor: number;
  data_vencimento: string;
  data_pagamento: string | null;
  status: StatusPagamento;
  competencia: string | null;
};
export type ModeloContrato = {
  id: string;
  nome: string;
  texto_base: string;
};
export type Contrato = {
  id: string;
  cliente_id: string;
  modelo_id: string | null;
  data_inicio: string;
  data_vencimento: string;
  ativo: boolean;
  arquivo_pdf: string | null;
  arquivo_nome: string | null;
};
export type LinhaContrato = Omit<
  Contrato,
  "cliente_id" | "modelo_id" | "arquivo_pdf" | "arquivo_nome"
> & {
  modelo_nome: string | null;
  tem_pdf: boolean;
};
export type MinutaContrato = {
  cliente_nome: string;
  modelo_nome: string;
  texto_base: string;
  valores: Record<string, string | null>;
};

type Tabela<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};
type PerfilInput = Omit<
  PerfilFinanceiro,
  "valor_mensalidade" | "recorrencia_inicio" | "whatsapp_cobranca"
> & {
  valor_mensalidade: string;
  recorrencia_inicio?: string | null;
  whatsapp_cobranca?: string | null;
};
type PagamentoInput = Omit<Pagamento, "id" | "valor" | "competencia"> & {
  valor: string;
};
type ContratoInput = Omit<
  Contrato,
  "id" | "arquivo_pdf" | "arquivo_nome" | "data_vencimento"
> & {
  data_vencimento: string | null;
};

export type TabelasFinanceiro = {
  financeiro_clientes: Tabela<
    PerfilFinanceiro,
    PerfilInput,
    Partial<Omit<PerfilInput, "cliente_id">>
  >;
  dados_contratuais: Tabela<
    DadosContratuais,
    DadosContratuais,
    Partial<Omit<DadosContratuais, "cliente_id">>
  >;
  pagamentos: Tabela<
    Pagamento,
    PagamentoInput,
    Partial<Omit<PagamentoInput, "cliente_id">>
  >;
  modelos_contrato: Tabela<
    ModeloContrato,
    Omit<ModeloContrato, "id">,
    Partial<Omit<ModeloContrato, "id">>
  >;
  contratos: Tabela<
    Contrato,
    ContratoInput,
    Partial<
      Omit<ContratoInput, "cliente_id"> &
        Pick<Contrato, "arquivo_pdf" | "arquivo_nome">
    >
  >;
};
export type FuncoesFinanceiro = {
  financeiro_gerar_recorrencias: {
    Args: { p_mes: string; p_cliente?: string };
    Returns: number;
  };
  financeiro_totais_mes: {
    Args: { p_mes: string; p_cliente?: string };
    Returns: { estado: EstadoCarteira; quantidade: number; valor: number }[];
  };
  financeiro_resumo: {
    Args: { p_cliente: string };
    Returns: ResumoFinanceiro[];
  };
  contratos_listar: { Args: { p_cliente: string }; Returns: LinhaContrato[] };
  contrato_minuta: { Args: { p_id: string }; Returns: MinutaContrato[] };
};
