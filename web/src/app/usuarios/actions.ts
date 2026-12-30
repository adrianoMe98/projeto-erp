"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { emailErp, papelErp } from "@/lib/acessos";
import { requireAdmin } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { supabaseConfig } from "@/lib/config";
import { clienteAuth, destinoParaSenha } from "@/lib/supabase/acessos";

export type EstadoUsuario = { erro?: string };

export async function salvarUsuario(
  id: string | null,
  _estado: EstadoUsuario,
  form: FormData,
): Promise<EstadoUsuario> {
  const { supabase, user } = await requireAdmin();
  const nome = form.get("nome");
  const papel = form.get("papel");
  const cliente = form.get("cliente") || undefined;
  if (
    typeof nome !== "string" ||
    !nome.trim() ||
    Array.from(nome.trim()).length > 150 ||
    !papelErp(papel)
  )
    return { erro: "Confira o nome e o papel do usuário." };
  if (papel === "cliente" && !isUuid(cliente))
    return { erro: "Selecione a empresa do usuário." };

  if (isUuid(cliente) && papel === "cliente") {
    const empresa = await supabase
      .from("clientes")
      .select("id")
      .eq("id", cliente)
      .maybeSingle();
    if (empresa.error || !empresa.data)
      return { erro: "Empresa indisponível." };
  }
  let usuario = id;
  if (usuario === null) {
    const email = emailErp(form.get("email"));
    if (!email) return { erro: "Informe um e-mail válido." };
    const config = supabaseConfig();
    const chave = process.env.ERP_AUTH_ADMIN_KEY?.trim();
    const destino = destinoParaSenha();
    const auth =
      chave && config && chave !== config.key ? clienteAuth(chave) : null;
    if (!auth || !destino)
      return { erro: "O envio de convites está indisponível." };
    const convite = await auth.auth.admin.inviteUserByEmail(email, {
      redirectTo: destino,
    });
    if (convite.error || !convite.data.user)
      return {
        erro: "Não foi possível enviar o convite. Confira se já existe uma conta para o e-mail.",
      };
    usuario = convite.data.user.id;
  }
  if (!isUuid(usuario) || usuario === user.id)
    return { erro: "Conta indisponível para edição." };
  const { error } = await supabase.rpc("erp_salvar_perfil", {
    p_id: usuario,
    p_nome: nome.trim(),
    p_papel: papel,
    p_cliente: papel === "cliente" && isUuid(cliente) ? cliente : undefined,
    p_ativo: form.get("ativo") === "on",
  });
  if (error)
    return {
      erro: id
        ? "Não foi possível salvar o acesso."
        : "O convite foi enviado. Localize a conta na lista para concluir o vínculo.",
    };
  revalidatePath("/usuarios");
  redirect("/usuarios");
}
