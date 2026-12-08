"use server";

import { redirect } from "next/navigation";
import { emailErp, tipoLinkSenha, tokenLinkSenha } from "@/lib/acessos";
import { clienteAuth, destinoParaSenha } from "@/lib/supabase/acessos";

export type EstadoSenha = { erro?: string; mensagem?: string };

export async function pedirRedefinicao(
  _estado: EstadoSenha,
  form: FormData,
): Promise<EstadoSenha> {
  const email = emailErp(form.get("email"));
  if (!email) return { erro: "Informe um e-mail válido." };
  const auth = clienteAuth();
  const destino = destinoParaSenha();
  if (!auth || !destino)
    return { erro: "A recuperação de senha está indisponível." };
  // A resposta é a mesma para contas existentes, desconhecidas e sob limite de envio.
  try {
    await auth.auth.resetPasswordForEmail(email, { redirectTo: destino });
  } catch {}
  return {
    mensagem:
      "Se o e-mail estiver cadastrado, você receberá as instruções para redefinir a senha.",
  };
}

export async function definirSenha(
  _estado: EstadoSenha,
  form: FormData,
): Promise<EstadoSenha> {
  const token = form.get("token");
  const tipo = form.get("tipo");
  if (!tokenLinkSenha(token) || !tipoLinkSenha(tipo))
    return { erro: "O link está inválido ou expirou." };
  const senha = form.get("senha");
  if (
    typeof senha !== "string" ||
    Array.from(senha).length < 10 ||
    Buffer.byteLength(senha, "utf8") > 72
  )
    return { erro: "Use pelo menos 10 caracteres e até 72 bytes." };
  if (senha !== form.get("confirmacao"))
    return { erro: "As senhas precisam ser iguais." };
  const auth = clienteAuth();
  if (!auth) return { erro: "O serviço de acesso está indisponível." };
  try {
    const verificacao = await auth.auth.verifyOtp({
      token_hash: token,
      type: tipo,
    });
    if (verificacao.error || !verificacao.data.session)
      return {
        erro: "O link está inválido, expirou ou já foi usado. Solicite outro link.",
      };
    const troca = await auth.auth.updateUser({ password: senha });
    if (troca.error) {
      await auth.auth.signOut({ scope: "local" });
      return {
        erro: "Não foi possível definir a senha. Solicite outro link e escolha uma senha diferente.",
      };
    }
    await auth.auth.signOut({ scope: "global" });
  } catch {
    return {
      erro: "O serviço de acesso está indisponível. Solicite outro link para tentar novamente.",
    };
  }
  redirect("/login?senha=atualizada");
}
