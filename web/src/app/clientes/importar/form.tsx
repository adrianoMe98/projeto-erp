"use client";

import { useActionState } from "react";
import { importarPreCadastros } from "./actions";

export function FormularioPreCadastros() {
  const [resultado, enviar, pendente] = useActionState(
    importarPreCadastros,
    null,
  );
  return (
    <form action={enviar} className="form-card">
      <div className="form-grid">
        <label>
          Lista de clientes (.json)
          <input
            name="arquivo"
            type="file"
            accept=".json,application/json"
            required
          />
        </label>
      </div>
      <div className="form-footer">
        <button type="submit" disabled={pendente}>
          {pendente ? "Importando…" : "Importar como cadastros pendentes"}
        </button>
      </div>
      {resultado && "erro" in resultado && (
        <p className="error" role="alert">
          {resultado.erro}
        </p>
      )}
      {resultado && "resumo" in resultado && (
        <p role="status">
          {resultado.resumo.inseridos} pré-cadastro(s) criado(s).{" "}
          {resultado.resumo.existentes} cadastro(s) existente(s) preservado(s).
        </p>
      )}
    </form>
  );
}
