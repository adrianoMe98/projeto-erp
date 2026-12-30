"use client";

import { useActionState } from "react";
import { gerarMensalidades } from "./actions";

export function GerarMensalidades({
  mes,
  cliente,
}: {
  mes: string;
  cliente: string;
}) {
  const [estado, gerar, pendente] = useActionState(gerarMensalidades, {});
  return (
    <form action={gerar} className="financeiro-acoes">
      <input type="hidden" name="mes" value={mes} />
      <input type="hidden" name="cliente" value={cliente} />
      <button disabled={pendente}>
        {pendente ? "Gerando…" : "Gerar mensalidades"}
      </button>
      {estado.erro && <p role="alert">{estado.erro}</p>}
      {estado.gerados !== undefined && (
        <p className="m-0 muted" role="status">
          {estado.gerados
            ? `${estado.gerados} mensalidade(s) gerada(s).`
            : "Nenhuma mensalidade nova para esta seleção."}
        </p>
      )}
    </form>
  );
}
