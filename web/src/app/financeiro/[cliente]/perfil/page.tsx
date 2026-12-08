import Link from "next/link";
import { acessoFinanceiro } from "../../dados";
import { PerfilForm, RepresentanteForm } from "../../forms";

export default async function EditarPerfil({
  params,
}: {
  params: Promise<{ cliente: string }>;
}) {
  const { cliente } = await params;
  const { empresa, supabase } = await acessoFinanceiro(cliente, true);
  const [perfil, dados] = await Promise.all([
    supabase
      .from("financeiro_clientes")
      .select("*")
      .eq("cliente_id", cliente)
      .maybeSingle(),
    supabase
      .from("dados_contratuais")
      .select("*")
      .eq("cliente_id", cliente)
      .maybeSingle(),
  ]);
  if (perfil.error || dados.error)
    throw new Error("Não foi possível carregar o perfil financeiro.");
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href={"/financeiro/" + cliente}>← Contratos e financeiro</Link>
          <h1>Perfil financeiro e dados contratuais</h1>
          <p className="muted">{empresa.nome_fantasia}</p>
        </div>
      </div>
      <div className="financeiro-secoes">
        <PerfilForm cliente={cliente} perfil={perfil.data ?? undefined} />
        <RepresentanteForm
          cliente={cliente}
          dados={dados.data ?? undefined}
          representante={empresa.contato_principal}
        />
      </div>
    </>
  );
}
