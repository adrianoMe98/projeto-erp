"use client";

import { useActionState } from "react";
import {
  cadastrarDespesa,
  cancelarDespesa,
  reconhecerRenovacao,
} from "./actions";

export function DespesaForm({
  clientes,
  cliente,
  hoje,
}: {
  clientes: { id: string; nome_fantasia: string }[];
  cliente: string;
  hoje: string;
}) {
  const [estado, acao, pendente] = useActionState(cadastrarDespesa, {});
  return (
    <form action={acao} className="grid gap-3">
      <div className="form-grid">
        <label>
          Descrição
          <input name="descricao" minLength={3} maxLength={100} required />
        </label>
        <label>
          Valor da despesa (R$)
          <input
            name="valor"
            inputMode="decimal"
            placeholder="125,50"
            maxLength={18}
            required
          />
        </label>
        <label>
          Data do pagamento
          <input
            name="data"
            type="date"
            defaultValue={hoje}
            max={hoje}
            required
          />
        </label>
        <label>
          Empresa da despesa
          <select name="cliente" defaultValue={cliente}>
            <option value="">Despesa geral</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome_fantasia}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button className="justify-self-start" disabled={pendente}>
        Salvar despesa
      </button>
      {estado.erro && (
        <p role="alert" className="error m-0">
          {estado.erro}
        </p>
      )}
      {estado.sucesso && (
        <p role="status" className="m-0">
          {estado.sucesso}
        </p>
      )}
    </form>
  );
}

export function CancelarDespesa({ id }: { id: string }) {
  const [estado, acao, pendente] = useActionState(
    cancelarDespesa.bind(null, id),
    {},
  );
  return (
    <form
      action={acao}
      onSubmit={(evento) => {
        if (
          !window.confirm("Cancelar esta despesa e retirá-la do total do mês?")
        )
          evento.preventDefault();
      }}
    >
      <button className="secondary" disabled={pendente}>
        Cancelar despesa
      </button>
      {estado.erro && (
        <small role="alert" className="error">
          {estado.erro}
        </small>
      )}
    </form>
  );
}

export function LerAviso({
  id,
  vencimento,
  etapa,
}: {
  id: string;
  vencimento: string;
  etapa: number;
}) {
  const [estado, acao, pendente] = useActionState(
    reconhecerRenovacao.bind(null, id, vencimento, etapa),
    {},
  );
  return (
    <form action={acao}>
      <button className="secondary" disabled={pendente}>
        Marcar como visto
      </button>
      {estado.erro && (
        <small role="alert" className="error">
          {estado.erro}
        </small>
      )}
      {estado.sucesso && <small role="status">{estado.sucesso}</small>}
    </form>
  );
}
