import Link from "next/link";
import { notFound } from "next/navigation";
import { createElement, Fragment, type ReactNode } from "react";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { formatCnpj } from "@/lib/clientes";
import { interpretarModelo, type NoModelo } from "@/lib/modelo-contrato";
import { Imprimir } from "./imprimir";

function renderizar(
  nos: NoModelo[],
  valores: Record<string, string | null>,
): ReactNode[] {
  return nos.map((no, key) => {
    if (no.tipo === "texto") return <Fragment key={key}>{no.valor}</Fragment>;
    if (no.tipo === "campo") {
      const valor = valores[no.valor] ?? "";
      return (
        <Fragment key={key}>
          {no.valor === "cliente.cnpj" && valor ? formatCnpj(valor) : valor}
        </Fragment>
      );
    }
    if (no.nome === "br") return <br key={key} />;
    const filhos = ["table", "thead", "tbody", "tr"].includes(no.nome)
      ? no.filhos.filter(
          (filho) => filho.tipo !== "texto" || filho.valor.trim(),
        )
      : no.filhos;
    return createElement(no.nome, { key }, renderizar(filhos, valores));
  });
}

export default async function Minuta({
  params,
}: {
  params: Promise<{ cliente: string; id: string }>;
}) {
  const { supabase } = await requireAccess();
  const { cliente, id } = await params;
  if (!isUuid(cliente) || !isUuid(id)) notFound();
  const { data: contrato, error } = await supabase
    .from("contratos")
    .select("id")
    .eq("id", id)
    .eq("cliente_id", cliente)
    .maybeSingle();
  if (error) throw new Error("Não foi possível consultar o contrato.");
  if (!contrato) notFound();
  const { data, error: erroMinuta } = await supabase
    .rpc("contrato_minuta", { p_id: id })
    .maybeSingle();
  if (erroMinuta) throw new Error("Não foi possível carregar a minuta.");
  if (!data) notFound();
  let documento: ReactNode;
  try {
    documento = renderizar(interpretarModelo(data.texto_base), data.valores);
  } catch {
    return <p className="notice">A minuta precisa ser revisada pela equipe.</p>;
  }
  return (
    <>
      <div className="page-heading financeiro-no-print">
        <div>
          <Link href={"/financeiro/" + cliente}>← Contratos e financeiro</Link>
          <h1>Minuta de contrato</h1>
          <p className="muted">
            {data.cliente_nome} · {data.modelo_nome}
          </p>
        </div>
        <Imprimir />
      </div>
      <article className="folha-contrato" aria-label="Texto da minuta">
        {documento}
      </article>
    </>
  );
}
