"use client";

import { useActionState } from "react";
import { agendarTelegram, salvarChave } from "./actions";

export function FormChave({ cadastrada }: { cadastrada: boolean }) {
  const [estado, acao, pendente] = useActionState(salvarChave, {});
  return (
    <form action={acao} className="mt-4 grid gap-3">
      <p className="muted m-0 text-sm">
        Esta chave vale para todos os clientes Pix. Confira a titularidade no
        banco. Prefira uma chave aleatória. Também aceitamos e-mail ou telefone
        com DDI.
      </p>
      <div className="form-grid">
        <label>
          Chave Pix de recebimento
          <input name="chave" maxLength={77} autoComplete="off" required />
        </label>
        <label>
          Confirme a chave Pix
          <input
            name="confirmacao"
            maxLength={77}
            autoComplete="off"
            required
          />
        </label>
      </div>
      <div className="financeiro-acoes">
        <button disabled={pendente}>Salvar chave Pix</button>
        {cadastrada && (
          <button
            className="secondary"
            name="acao"
            value="remover"
            formNoValidate
            disabled={pendente}
            onClick={(e) => {
              if (
                !window.confirm(
                  "Remover a chave e pausar os lembretes Pix de todos os clientes?",
                )
              )
                e.preventDefault();
            }}
          >
            Remover chave
          </button>
        )}
      </div>
      {estado.erro && (
        <span className="error" role="alert">
          {estado.erro}
        </span>
      )}
      {estado.sucesso && <span role="status">{estado.sucesso}</span>}
    </form>
  );
}

export function FormTelegram({
  cliente,
  avisos,
  habilitado,
}: {
  cliente: string;
  avisos: number | null;
  habilitado: boolean;
}) {
  const [estado, acao, pendente] = useActionState(
    agendarTelegram.bind(null, cliente),
    {},
  );
  return (
    <form action={acao} className="grid gap-3">
      {habilitado && (
        <>
          {!avisos && (
            <label>
              Código de autorização do Telegram
              <input name="codigo" maxLength={36} autoComplete="off" required />
              <small>
                O cliente deve enviar /start ao bot em conversa privada.
                Confirme a identidade do cliente e use o código recebido em até
                30 minutos.
              </small>
            </label>
          )}
          <label>
            Quando lembrar
            <select name="avisos" defaultValue={avisos ?? 2}>
              <option value="2">No vencimento e 3 dias depois</option>
              <option value="3">
                3 dias antes, no vencimento e 3 dias depois
              </option>
            </select>
          </label>
          <small className="muted">
            Somente mensalidades Pix já geradas e em aberto. A partir das 9h, no
            horário de Fortaleza. O cliente pode cancelar com /stop.
          </small>
          <button className="justify-self-start" disabled={pendente}>
            {avisos ? "Atualizar frequência" : "Ativar lembretes"}
          </button>
        </>
      )}
      {avisos && (
        <button
          className="secondary justify-self-start"
          formNoValidate
          disabled={pendente}
          name="desvincular"
          value="sim"
        >
          Desvincular Telegram
        </button>
      )}
      {estado.erro && (
        <span className="error" role="alert">
          {estado.erro}
        </span>
      )}
      {estado.sucesso && <span role="status">{estado.sucesso}</span>}
    </form>
  );
}
