import Link from "next/link";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/chamados";
import { reais } from "@/lib/financeiro";
import { acessoPix, lancamentoPix } from "../dados";
import { CriarPixForm } from "../forms";

export default async function NovoPix({
  params,
  searchParams,
}: {
  params: Promise<{ cliente: string }>;
  searchParams: Promise<{ pagamento?: string }>;
}) {
  const [{ cliente }, { pagamento }] = await Promise.all([
    params,
    searchParams,
  ]);
  const { supabase, empresa } = await acessoPix(cliente, true);
  if (!isUuid(pagamento)) notFound();
  const lancamento = await lancamentoPix(supabase, cliente, pagamento);

  return (
    <>
      <div className="page-heading">
        <div>
          <Link href={"/financeiro/" + cliente}>← Financeiro</Link>
          <h1>Nova cobrança Pix simulada</h1>
          <p className="muted">
            {empresa.nome_fantasia} · {lancamento.referencia} ·{" "}
            {reais(lancamento.valor)}
          </p>
        </div>
      </div>
      {lancamento.status === "P" ? (
        <p className="notice">O lançamento já está pago.</p>
      ) : (
        <CriarPixForm
          cliente={cliente}
          pagamento={pagamento}
          referencia={lancamento.referencia}
        />
      )}
    </>
  );
}
