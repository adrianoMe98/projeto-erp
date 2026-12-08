"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { criarPix, simularPix, type EstadoFormularioPix } from "./actions";

function Feedback({ estado }: { estado: EstadoFormularioPix }) {
  return (
    <>
      {estado.erro && (
        <p className="error" role="alert">
          {estado.erro}
        </p>
      )}
      {estado.mensagem && (
        <p className="notice" role="status">
          {estado.mensagem}
        </p>
      )}
    </>
  );
}

export function CriarPixForm({
  cliente,
  pagamento,
  referencia,
}: {
  cliente: string;
  pagamento: string;
  referencia: string;
}) {
  const [descricao, setDescricao] = useState(referencia);
  const [estado, acao, pendente] = useActionState(
    criarPix.bind(null, cliente, pagamento),
    {},
  );
  return (
    <form action={acao} className="form-card grid gap-4">
      <label>
        Descrição da cobrança
        <input
          name="descricao"
          value={descricao}
          onChange={(event) => setDescricao(event.target.value)}
          maxLength={140}
          required
        />
      </label>
      <Feedback estado={estado} />
      <div className="flex flex-wrap justify-end gap-2">
        <Link className="button secondary" href={"/financeiro/" + cliente}>
          Voltar
        </Link>
        <button disabled={pendente}>
          {pendente ? "Gerando…" : "Gerar cobrança simulada"}
        </button>
      </div>
    </form>
  );
}

export function ConfirmarPixForm({
  cliente,
  id,
  disponivel,
}: {
  cliente: string;
  id: string;
  disponivel: boolean;
}) {
  const [estado, acao, pendente] = useActionState(
    simularPix.bind(null, cliente, id),
    {},
  );
  return (
    <form action={acao} className="grid gap-3">
      <Feedback estado={estado} />
      {disponivel && (
        <div>
          <button disabled={pendente}>
            {pendente ? "Confirmando…" : "Simular confirmação de pagamento"}
          </button>
        </div>
      )}
    </form>
  );
}
