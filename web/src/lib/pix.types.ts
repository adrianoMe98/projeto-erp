export type StatusPix = "pendente" | "paga" | "expirada" | "cancelada";

export type CobrancaPix = {
  id: string;
  pagamento_id: string;
  cliente_id: string;
  txid: string;
  valor: number;
  descricao: string;
  status: StatusPix;
  criado_em: string;
  expira_em: string;
  pago_em: string | null;
};

export type EventoPix = {
  origem: "manual" | "webhook";
  evento_id: string;
  cobranca_id: string;
  valor: number;
  pago_em: string;
  processado_em: string;
};

export type TabelasPix = {
  pix_cobrancas: {
    Row: CobrancaPix;
    Insert: never;
    Update: never;
    Relationships: [];
  };
  pix_eventos: {
    Row: EventoPix;
    Insert: never;
    Update: never;
    Relationships: [];
  };
};

export type FuncoesPix = {
  pix_simulado_habilitado: {
    Args: Record<PropertyKey, never>;
    Returns: boolean;
  };
  pix_criar_cobranca: {
    Args: { p_pagamento: string; p_cliente: string; p_descricao: string };
    Returns: string;
  };
  pix_simular_pagamento: { Args: { p_cobranca: string }; Returns: boolean };
  pix_confirmar_webhook: {
    Args: {
      p_evento: string;
      p_txid: string;
      p_valor: string;
      p_pago_em?: string;
    };
    Returns: boolean;
  };
};
