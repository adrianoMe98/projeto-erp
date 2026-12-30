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
  telegram_cobranca: string | null;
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
  | "valor_mensalidade"
  | "recorrencia_inicio"
  | "whatsapp_cobranca"
  | "telegram_cobranca"
> & {
  valor_mensalidade: string;
  recorrencia_inicio?: string | null;
  whatsapp_cobranca?: string | null;
  telegram_cobranca?: string | null;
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

export type Despesa = {
  id: string;
  cliente_id: string | null;
  descricao: string;
  valor: number;
  data: string;
  cancelada: boolean;
};
type CadastroDespesa = Omit<Despesa, "id" | "cancelada" | "valor"> & {
  valor: string;
};
export type TabelasFinanceiro = {
  financeiro_despesas: Tabela<Despesa, CadastroDespesa, { cancelada: boolean }>;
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
export type ResultadoTelegram = "reservado" | "aceito" | "recusado" | "incerto";
export type Lembrete = {
  pagamento_id: string;
  telegram_cobranca: string | null;
  avisos: number | null;
  ultimo_dia: string | null;
  resultado: ResultadoTelegram | null;
};
export type EnvioTelegram = Pick<
  LinhaCarteira,
  "nome_fantasia" | "referencia" | "valor" | "data_vencimento"
> & {
  envio_id: string;
  chat_id: string;
  etapa: -3 | 0 | 3;
};
export type PixMercadoPago = {
  ordem: string | null;
  codigo: string | null;
  estado:
    "reservada" | "pendente" | "paga" | "encerrada" | "revisao" | "expirada";
  valor: number;
  expira_em: string | null;
};
export type FuncoesFinanceiro = {
  financeiro_registrar_lembrete: {
    Args: { p_pagamento: string; p_canal: "whatsapp" | "telegram" };
    Returns: boolean;
  };
  financeiro_historico_lembretes: {
    Args: { p_cliente: string; p_mes: string };
    Returns: {
      id: string;
      registrado_em: string;
      referencia: string;
      canal: "whatsapp" | "telegram";
      resultado: ResultadoTelegram | "informado";
    }[];
  };
  financeiro_painel: {
    Args: { p_mes: string; p_cliente?: string };
    Returns: {
      recebido_caixa: number;
      despesas_caixa: number;
      saldo_caixa: number;
      cobrado: number;
      recebido_competencia: number;
      a_receber: number;
      atrasado: number;
    }[];
  };
  financeiro_relatorio_horas: {
    Args: { p_mes: string; p_cliente?: string };
    Returns: {
      cliente_id: string;
      empresa: string;
      franquia: number;
      consumidas: number;
      saldo: number;
    }[];
  };
  financeiro_renovacoes: {
    Args: { p_cliente?: string };
    Returns: {
      id: string;
      cliente_id: string;
      empresa: string;
      vencimento: string;
      dias: number;
      etapa: number;
      visto: boolean;
    }[];
  };
  financeiro_confirmar_renovacao: {
    Args: { p_id: string; p_vencimento: string; p_etapa: number };
    Returns: undefined;
  };
  financeiro_mp_reservar: {
    Args: { p_cliente: string; p_pagamento: string };
    Returns: {
      id: string;
      valor: number;
      criada_em: string;
      ordem: string | null;
    }[];
  };
  financeiro_mp_consultar: {
    Args: { p_cliente: string; p_pagamento: string };
    Returns: PixMercadoPago[];
  };
  financeiro_mp_confirmar: {
    Args: {
      p_ref: string;
      p_ordem: string;
      p_transacao: string;
      p_valor: string;
      p_estado: string;
      p_atualizada: string;
      p_sandbox: boolean;
      p_codigo?: string;
      p_expira?: string;
    };
    Returns: string;
  };
  financeiro_chave_pix: {
    Args: Record<PropertyKey, never>;
    Returns: string | null;
  };
  financeiro_salvar_pix: { Args: { p_chave: string }; Returns: undefined };
  financeiro_agendar_telegram: {
    Args: { p_cliente: string; p_avisos: number; p_codigo?: string };
    Returns: undefined;
  };
  financeiro_avisos_telegram: {
    Args: { p_cliente: string };
    Returns: number | null;
  };
  financeiro_lembretes: {
    Args: { p_pagamentos: string[] };
    Returns: Lembrete[];
  };
  telegram_comando: {
    Args: { p_chat: number; p_comando: "start" | "stop" };
    Returns: string;
  };
  telegram_reservar: {
    Args: Record<PropertyKey, never>;
    Returns: EnvioTelegram[];
  };
  telegram_finalizar: {
    Args: {
      p_envio: string;
      p_estado: Exclude<ResultadoTelegram, "reservado">;
    };
    Returns: undefined;
  };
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
