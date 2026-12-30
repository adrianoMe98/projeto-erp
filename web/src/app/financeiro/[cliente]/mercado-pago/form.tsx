"use client";

import { useActionState, useState } from "react";
import { atualizarPixTeste } from "./actions";

export function ConsultarPixTeste({
  cliente,
  pagamento,
  criada,
}: {
  cliente: string;
  pagamento: string;
  criada: boolean;
}) {
  const [estado, acao, pendente] = useActionState(
    atualizarPixTeste.bind(null, cliente, pagamento),
    {},
  );
  return (
    <form action={acao} className="grid justify-items-start gap-3">
      <button disabled={pendente}>
        {pendente
          ? "Consultando…"
          : criada
            ? "Consultar situação"
            : "Gerar Pix de teste"}
      </button>
      {estado.erro && (
        <p className="error m-0" role="alert">
          {estado.erro}
        </p>
      )}
      {estado.sucesso && (
        <p className="m-0" role="status">
          {estado.sucesso}
        </p>
      )}
    </form>
  );
}

export function CopiarPixTeste({ codigo }: { codigo: string }) {
  const [retorno, setRetorno] = useState("");
  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo);
      setRetorno("Código copiado.");
    } catch {
      setRetorno("Selecione o código no campo para copiar.");
    }
  }
  return (
    <div className="grid justify-items-start gap-3">
      <label className="w-full">
        Pix Copia e Cola
        <textarea
          value={codigo}
          rows={3}
          readOnly
          className="font-mono"
          onFocus={(evento) => evento.target.select()}
        />
      </label>
      <button type="button" className="secondary" onClick={copiar}>
        Copiar código de teste
      </button>
      {retorno && <span role="status">{retorno}</span>}
    </div>
  );
}
