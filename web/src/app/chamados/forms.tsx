"use client";

import Link from "next/link";
import { useActionState } from "react";
import { statusChamado, tiposEquipamento } from "@/lib/chamados";
import type { Chamado, Cliente, Equipamento } from "@/lib/database.types";
import { cadastrarEquipamento, registrarHoras, salvarChamado } from "./actions";

export function ChamadoForm({
  chamado,
  clientes,
  clienteSelecionado,
  equipamentos,
}: {
  chamado?: Chamado;
  clientes?: Pick<Cliente, "id" | "nome_fantasia">[];
  clienteSelecionado?: string;
  equipamentos?: Pick<Equipamento, "id" | "nome" | "ativo">[];
}) {
  const [state, action, pending] = useActionState(
    salvarChamado.bind(null, chamado?.id ?? null),
    {},
  );
  return (
    <form action={action} className="form-card helpdesk-form">
      {chamado && <h2>Editar chamado</h2>}
      {clientes && (
        <div className="helpdesk-field">
          <label htmlFor="chamado-cliente">Cliente</label>
          <select
            id="chamado-cliente"
            name="cliente_id"
            defaultValue={state.values?.cliente_id ?? clienteSelecionado ?? ""}
            required
          >
            <option value="" disabled>
              Selecione uma empresa
            </option>
            {clientes.map((cliente) => (
              <option key={cliente.id} value={cliente.id}>
                {cliente.nome_fantasia}
              </option>
            ))}
          </select>
        </div>
      )}
      <label>
        Título
        <input
          name="titulo"
          defaultValue={state.values?.titulo ?? chamado?.titulo}
          required
          minLength={5}
          maxLength={200}
        />
      </label>
      <label>
        Descrição do chamado
        <textarea
          name="descricao"
          defaultValue={state.values?.descricao ?? chamado?.descricao}
          required
          minLength={10}
          rows={5}
        />
      </label>
      {chamado && (
        <div className="form-grid">
          <div className="helpdesk-field">
            <label htmlFor="chamado-status">Estado</label>
            <select
              id="chamado-status"
              name="status"
              defaultValue={state.values?.status ?? chamado.status}
            >
              {Object.entries(statusChamado).map(([valor, nome]) => (
                <option key={valor} value={valor}>
                  {nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <div className="helpdesk-field">
              <label htmlFor="chamado-equipamento">Equipamento</label>
              <select
                id="chamado-equipamento"
                name="equipamento_id"
                defaultValue={
                  state.values?.equipamento_id ?? chamado.equipamento_id ?? ""
                }
              >
                <option value="">Sem equipamento</option>
                {equipamentos?.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.nome}
                    {eq.ativo ? "" : " (inativo)"}
                  </option>
                ))}
              </select>
            </div>
            <Link
              href={"/chamados/" + chamado.id + "/equipamento"}
              className="field-link"
            >
              Cadastrar equipamento
            </Link>
          </div>
        </div>
      )}
      {state.error && (
        <p role="alert" className="error">
          {state.error}
        </p>
      )}
      <div className="form-footer">
        {!chamado && (
          <Link className="button secondary" href="/chamados">
            Cancelar
          </Link>
        )}
        <button disabled={pending}>
          {chamado ? "Salvar chamado" : "Registrar chamado"}
        </button>
      </div>
    </form>
  );
}

export function HorasForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(
    registrarHoras.bind(null, id),
    {},
  );
  return (
    <form action={action} className="form-card helpdesk-form">
      <h2>Registrar horas</h2>
      <label>
        Atividade realizada
        <textarea
          name="descricao_atividade"
          defaultValue={state.values?.descricao_atividade}
          required
          rows={3}
        />
      </label>
      <label>
        Tempo gasto (horas)
        <input
          name="tempo_gasto"
          inputMode="decimal"
          defaultValue={state.values?.tempo_gasto}
          placeholder="Ex.: 1,50"
          required
          maxLength={8}
        />
      </label>
      {state.error && (
        <p role="alert" className="error">
          {state.error}
        </p>
      )}
      <div className="form-footer">
        <button disabled={pending}>Registrar horas</button>
      </div>
    </form>
  );
}

export function EquipamentoForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(
    cadastrarEquipamento.bind(null, id),
    {},
  );
  return (
    <form action={action} className="form-card helpdesk-form">
      <label>
        Nome do equipamento
        <input
          name="nome"
          defaultValue={state.values?.nome}
          required
          maxLength={100}
        />
      </label>
      <div className="form-grid">
        <div className="helpdesk-field">
          <label htmlFor="equipamento-tipo">Tipo</label>
          <select
            id="equipamento-tipo"
            name="tipo"
            defaultValue={state.values?.tipo ?? ""}
            required
          >
            <option value="" disabled>
              Selecione um tipo
            </option>
            {Object.entries(tiposEquipamento).map(([valor, nome]) => (
              <option key={valor} value={valor}>
                {nome}
              </option>
            ))}
          </select>
        </div>
        <label>
          IP de gerência (opcional)
          <input
            name="ip_gerencia"
            defaultValue={state.values?.ip_gerencia}
            maxLength={45}
          />
        </label>
      </div>
      {state.error && (
        <p role="alert" className="error">
          {state.error}
        </p>
      )}
      <div className="form-footer">
        <Link className="button secondary" href={"/chamados/" + id}>
          Cancelar
        </Link>
        <button disabled={pending}>Salvar equipamento</button>
      </div>
    </form>
  );
}
