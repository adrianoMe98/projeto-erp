"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { papeisErp, papelErp } from "@/lib/acessos";
import type { Papel, UsuarioErp } from "@/lib/database.types";
import { salvarUsuario } from "./actions";

export function UsuarioForm({
  usuario,
  clientes,
}: {
  usuario?: UsuarioErp;
  clientes: { id: string; nome_fantasia: string }[];
}) {
  const [estado, acao, pendente] = useActionState(
    salvarUsuario.bind(null, usuario?.id ?? null),
    {},
  );
  const [papel, setPapel] = useState<Papel>(usuario?.papel ?? "cliente");
  return (
    <form className="form-card grid gap-4" action={acao}>
      {usuario ? (
        <p className="muted">{usuario.email}</p>
      ) : (
        <label>
          E-mail
          <input name="email" type="email" maxLength={254} required />
        </label>
      )}
      <label>
        Nome
        <input
          name="nome"
          defaultValue={usuario?.nome ?? ""}
          maxLength={150}
          required
        />
      </label>
      <div className="grid gap-2">
        <label htmlFor="usuario-papel">Papel</label>
        <select
          id="usuario-papel"
          name="papel"
          value={papel}
          onChange={(event) => {
            if (papelErp(event.target.value)) setPapel(event.target.value);
          }}
        >
          {Object.entries(papeisErp).map(([id, rotulo]) => (
            <option key={id} value={id}>
              {rotulo}
            </option>
          ))}
        </select>
      </div>
      {papel === "cliente" && (
        <div className="grid gap-2">
          <label htmlFor="usuario-cliente">Empresa</label>
          <select
            id="usuario-cliente"
            name="cliente"
            defaultValue={usuario?.cliente_id ?? ""}
            required
          >
            <option value="">Selecione a empresa</option>
            {clientes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nome_fantasia}
              </option>
            ))}
          </select>
        </div>
      )}
      <label className="check-label m-0!">
        <input
          type="checkbox"
          name="ativo"
          defaultChecked={usuario?.ativo ?? true}
        />{" "}
        Acesso ativo
      </label>
      {estado.erro && (
        <p className="error" role="alert">
          {estado.erro}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <Link className="button secondary" href="/usuarios">
          Voltar
        </Link>
        <button disabled={pendente}>
          {pendente
            ? "Salvando…"
            : usuario
              ? "Salvar acesso"
              : "Enviar convite"}
        </button>
      </div>
    </form>
  );
}
