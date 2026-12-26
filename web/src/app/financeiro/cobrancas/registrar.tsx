"use client";

import { useActionState } from "react";
import { registrarLembrete } from "./actions";

export function RegistrarLembrete({
  pagamento,
  whatsapp,
  telegram,
}: {
  pagamento: string;
  whatsapp: boolean;
  telegram: boolean;
}) {
  const [estado, acao, pendente] = useActionState(
    registrarLembrete.bind(null, pagamento),
    {},
  );
  return (
    <form action={acao} className="grid gap-2">
      <label>
        Já enviou o lembrete?
        <select name="canal" aria-label="Canal do envio manual">
          {whatsapp && <option value="whatsapp">WhatsApp</option>}
          {telegram && <option value="telegram">Telegram</option>}
        </select>
      </label>
      <button className="secondary justify-self-start" disabled={pendente}>
        Registrar envio manual
      </button>
      {estado.erro && (
        <small className="error" role="alert">
          {estado.erro}
        </small>
      )}
      {estado.sucesso && <small role="status">{estado.sucesso}</small>}
    </form>
  );
}
