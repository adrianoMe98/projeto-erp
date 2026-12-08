"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { tipoLinkSenha, tokenLinkSenha } from "@/lib/acessos";
import { definirSenha, pedirRedefinicao, type EstadoSenha } from "./actions";

function Feedback({ estado }: { estado: EstadoSenha }) {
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

export function RecuperarSenhaForm() {
  const [estado, acao, pendente] = useActionState(pedirRedefinicao, {});
  return (
    <form className="form-stack" action={acao}>
      <label>
        E-mail
        <input
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
        />
      </label>
      <Feedback estado={estado} />
      <button disabled={pendente}>
        {pendente ? "Enviando…" : "Enviar instruções"}
      </button>
    </form>
  );
}

export function RedefinirSenhaForm() {
  const [estado, acao, pendente] = useActionState(definirSenha, {});
  const [link, setLink] = useState<
    { token: string; tipo: "recovery" | "invite" } | null | undefined
  >();
  useEffect(() => {
    const dados = new URLSearchParams(window.location.hash.slice(1));
    const token = dados.get("token_hash");
    const tipo = dados.get("type");
    setLink(
      tokenLinkSenha(token) && tipoLinkSenha(tipo) ? { token, tipo } : null,
    );
  }, []);
  if (link === undefined) return <p role="status">Validando o link…</p>;
  if (!link)
    return (
      <p>
        O link está indisponível.{" "}
        <Link href="/login/recuperar">Solicitar novo link</Link>
      </p>
    );
  return (
    <form className="form-stack" action={acao}>
      <input type="hidden" name="token" value={link.token} />
      <input type="hidden" name="tipo" value={link.tipo} />
      <label>
        Nova senha
        <input
          name="senha"
          type="password"
          minLength={10}
          maxLength={72}
          autoComplete="new-password"
          required
        />
      </label>
      <label>
        Confirme a nova senha
        <input
          name="confirmacao"
          type="password"
          minLength={10}
          maxLength={72}
          autoComplete="new-password"
          required
        />
      </label>
      <Feedback estado={estado} />
      <button disabled={pendente}>
        {pendente ? "Salvando…" : "Salvar nova senha"}
      </button>
    </form>
  );
}
