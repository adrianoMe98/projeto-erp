"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Selecionar } from "@/app/ipam/forms";
import { estadosPagamento, formasPagamento } from "@/lib/financeiro";
import type {
  Contrato,
  DadosContratuais,
  ModeloContrato,
  Pagamento,
  PerfilFinanceiro,
} from "@/lib/financeiro.types";
import { camposContrato } from "@/lib/modelo-contrato";
import {
  anexarContrato,
  salvarContrato,
  salvarModelo,
  salvarPagamento,
  salvarPerfil,
  salvarRepresentante,
} from "./actions";

function Rodape({
  erro,
  voltar,
  pendente,
  texto,
}: {
  erro?: string;
  voltar?: string;
  pendente: boolean;
  texto: string;
}) {
  return (
    <>
      {erro && (
        <p className="error" role="alert">
          {erro}
        </p>
      )}
      <div className="form-footer">
        {voltar && (
          <Link className="button secondary" href={voltar}>
            Cancelar
          </Link>
        )}
        <button disabled={pendente}>{pendente ? "Salvando…" : texto}</button>
      </div>
    </>
  );
}

function opcoes(rotulos: Record<string, string>) {
  return Object.entries(rotulos).map(([id, nome]) => ({ id, nome }));
}

export function PerfilForm({
  cliente,
  perfil,
}: {
  cliente: string;
  perfil?: PerfilFinanceiro;
}) {
  const [state, action, pending] = useActionState(
    salvarPerfil.bind(null, cliente, !!perfil),
    {},
  );
  return (
    <form action={action} className="form-card financeiro-form">
      <h2>Perfil financeiro</h2>
      <div className="form-grid">
        <label>
          Mensalidade (R$)
          <input
            name="valor_mensalidade"
            inputMode="decimal"
            placeholder="1.500,00"
            required
            maxLength={18}
            defaultValue={
              state.values?.valor_mensalidade ?? perfil?.valor_mensalidade
            }
          />
        </label>
        <label>
          Dia de vencimento
          <input
            name="dia_vencimento"
            type="number"
            min={1}
            max={31}
            step={1}
            required
            defaultValue={
              state.values?.dia_vencimento ?? perfil?.dia_vencimento
            }
          />
        </label>
        <Selecionar
          nome="forma_pagamento"
          rotulo="Forma de pagamento"
          valor={
            state.values?.forma_pagamento ?? perfil?.forma_pagamento ?? "PIX"
          }
          opcoes={opcoes(formasPagamento)}
        />
      </div>
      <div className="form-grid">
        <label>
          Primeira competência automática
          <input
            type="month"
            name="recorrencia_inicio"
            defaultValue={
              state.values?.recorrencia_inicio ??
              perfil?.recorrencia_inicio?.slice(0, 7)
            }
          />
          <small>Deixe em branco para pausar a geração mensal.</small>
        </label>
      </div>
      <div className="form-grid">
        <label>
          WhatsApp autorizado para cobranças
          <input
            name="whatsapp_cobranca"
            type="tel"
            maxLength={24}
            placeholder="+5585999999999"
            defaultValue={
              state.values?.whatsapp_cobranca ?? perfil?.whatsapp_cobranca ?? ""
            }
          />
          <small>Use o telefone autorizado para lembretes no WhatsApp.</small>
        </label>
        <label>
          Telegram autorizado para cobranças
          <input
            name="telegram_cobranca"
            type="tel"
            maxLength={24}
            placeholder="+5585999999999"
            defaultValue={
              state.values?.telegram_cobranca ?? perfil?.telegram_cobranca ?? ""
            }
          />
          <small>
            Para envio manual, informe o telefone autorizado e localizável no
            Telegram.
          </small>
        </label>
      </div>
      <label>
        Observações internas
        <textarea
          name="observacoes"
          rows={3}
          defaultValue={state.values?.observacoes ?? perfil?.observacoes}
        />
      </label>
      <Rodape
        erro={state.error}
        pendente={pending}
        texto="Salvar perfil financeiro"
      />
    </form>
  );
}

export function RepresentanteForm({
  cliente,
  dados,
  representante,
}: {
  cliente: string;
  dados?: DadosContratuais;
  representante: string;
}) {
  const [state, action, pending] = useActionState(
    salvarRepresentante.bind(null, cliente, !!dados),
    {},
  );
  return (
    <form action={action} className="form-card financeiro-form">
      <h2>Dados contratuais</h2>
      <p className="muted">Representante · {representante}</p>
      <label>
        Endereço da sede
        <input
          name="endereco"
          maxLength={255}
          defaultValue={state.values?.endereco ?? dados?.endereco}
        />
      </label>
      <div className="form-grid">
        {(
          [
            ["nacionalidade", "Nacionalidade", 50],
            ["estado_civil", "Estado civil", 50],
            ["rg", "RG", 20],
            ["cpf", "CPF", 18],
          ] as const
        ).map(([nome, rotulo, tamanho]) => (
          <label key={nome}>
            {rotulo}
            <input
              name={nome}
              maxLength={tamanho}
              defaultValue={
                state.values?.[nome] ??
                dados?.[nome] ??
                (nome === "nacionalidade" ? "brasileiro(a)" : "")
              }
            />
          </label>
        ))}
      </div>
      <Rodape
        erro={state.error}
        pendente={pending}
        texto="Salvar dados contratuais"
      />
    </form>
  );
}

export function PagamentoForm({
  cliente,
  pagamento,
}: {
  cliente: string;
  pagamento?: Pagamento;
}) {
  const [state, action, pending] = useActionState(
    salvarPagamento.bind(null, cliente, pagamento?.id ?? null),
    {},
  );
  return (
    <form action={action} className="form-card financeiro-form">
      <div className="form-grid">
        <label>
          Referência{" "}
          <input
            name="referencia"
            required
            maxLength={20}
            placeholder="Janeiro/2027"
            defaultValue={state.values?.referencia ?? pagamento?.referencia}
          />
        </label>
        <label>
          Valor (R$){" "}
          <input
            name="valor"
            inputMode="decimal"
            required
            maxLength={18}
            defaultValue={state.values?.valor ?? pagamento?.valor}
          />
        </label>
        <label>
          Data de vencimento{" "}
          <input
            name="data_vencimento"
            type="date"
            required
            defaultValue={
              state.values?.data_vencimento ?? pagamento?.data_vencimento
            }
          />
        </label>
        <label>
          Data do pagamento{" "}
          <input
            name="data_pagamento"
            type="date"
            defaultValue={
              state.values?.data_pagamento ?? pagamento?.data_pagamento ?? ""
            }
          />
        </label>
        <Selecionar
          nome="status"
          rotulo="Estado"
          valor={state.values?.status ?? pagamento?.status ?? "A"}
          opcoes={opcoes(estadosPagamento)}
        />
      </div>
      <Rodape
        erro={state.error}
        voltar={"/financeiro/" + cliente}
        pendente={pending}
        texto="Salvar lançamento"
      />
    </form>
  );
}

export function ModeloForm({ modelo }: { modelo?: ModeloContrato }) {
  const [state, action, pending] = useActionState(
    salvarModelo.bind(null, modelo?.id ?? null),
    {},
  );
  return (
    <form action={action} className="form-card financeiro-form">
      <h2>{modelo ? "Editar modelo" : "Novo modelo"}</h2>
      <label>
        Nome do modelo{" "}
        <input
          name="nome"
          maxLength={150}
          required
          defaultValue={state.values?.nome ?? modelo?.nome}
        />
      </label>
      <label>
        Texto do modelo{" "}
        <textarea
          name="texto_base"
          rows={12}
          required
          defaultValue={state.values?.texto_base ?? modelo?.texto_base}
          placeholder="Contratante {{ cliente.razao_social }}, CNPJ {{ cliente.cnpj }}."
        />
      </label>
      <details className="financeiro-variaveis">
        <summary>Variáveis e formatação disponíveis</summary>
        <dl>
          {Object.entries(camposContrato).map(([campo, descricao]) => (
            <div key={campo}>
              <dt>
                <code>{"{{ " + campo + " }}"}</code>
              </dt>
              <dd>{descricao}</dd>
            </div>
          ))}
        </dl>
        <p>
          Use parágrafos, títulos, negrito, listas e tabelas com tags HTML de
          formatação.
        </p>
      </details>
      <Rodape
        erro={state.error}
        voltar={modelo ? "/financeiro/modelos" : undefined}
        pendente={pending}
        texto="Salvar modelo"
      />
    </form>
  );
}

export function ContratoForm({
  cliente,
  contrato,
  modelos,
  inicio,
}: {
  cliente: string;
  contrato?: Contrato;
  modelos: Pick<ModeloContrato, "id" | "nome">[];
  inicio: string;
}) {
  const [state, action, pending] = useActionState(
    salvarContrato.bind(null, cliente, contrato?.id ?? null),
    {},
  );
  return (
    <form action={action} className="form-card financeiro-form">
      <Selecionar
        nome="modelo_id"
        rotulo="Modelo de contrato"
        valor={state.values?.modelo_id ?? contrato?.modelo_id}
        opcoes={modelos}
        vazia="Sem modelo"
      />
      <div className="form-grid">
        <label>
          Data de início{" "}
          <input
            name="data_inicio"
            type="date"
            required
            defaultValue={
              state.values?.data_inicio ?? contrato?.data_inicio ?? inicio
            }
          />
        </label>
        <label>
          Data de vencimento{" "}
          <input
            name="data_vencimento"
            type="date"
            defaultValue={
              state.values?.data_vencimento ?? contrato?.data_vencimento ?? ""
            }
          />
          <small className="muted">Em branco, a vigência é de um ano.</small>
        </label>
      </div>
      <label className="check-label">
        <input
          name="ativo"
          type="checkbox"
          defaultChecked={
            state.values
              ? state.values.ativo === "on"
              : (contrato?.ativo ?? true)
          }
        />
        Contrato ativo
      </label>
      <Rodape
        erro={state.error}
        voltar={"/financeiro/" + cliente}
        pendente={pending}
        texto="Salvar contrato"
      />
    </form>
  );
}

export function AnexoForm({
  cliente,
  contrato,
}: {
  cliente: string;
  contrato: Contrato;
}) {
  const [state, action, pending] = useActionState(
    anexarContrato.bind(null, cliente, contrato.id),
    {},
  );
  return (
    <form action={action} className="form-card financeiro-form">
      <h2>Documento assinado</h2>
      {contrato.arquivo_pdf && (
        <a
          href={"/financeiro/" + cliente + "/contrato/" + contrato.id + "/pdf"}
        >
          Baixar PDF assinado
        </a>
      )}
      <label>
        PDF assinado (até 10 MB)
        <input
          name="arquivo"
          type="file"
          accept="application/pdf,.pdf"
          required
        />
      </label>
      <Rodape
        erro={state.error}
        pendente={pending}
        texto={contrato.arquivo_pdf ? "Substituir PDF" : "Anexar PDF"}
      />
    </form>
  );
}
