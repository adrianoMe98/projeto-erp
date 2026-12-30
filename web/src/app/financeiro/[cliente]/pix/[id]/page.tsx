import Image from "next/image";
import Link from "next/link";
import { QrCode } from "lucide-react";
import { formatoDataHora } from "@/lib/chamados";
import { reais } from "@/lib/financeiro";
import { codigoPixSimulado, estadoPix, estadosPix } from "@/lib/pix";
import { cobrancaPix, lancamentoPix } from "../dados";
import { ConfirmarPixForm } from "../forms";

export default async function DetalhePix({
  params,
}: {
  params: Promise<{ cliente: string; id: string }>;
}) {
  const { cliente, id } = await params;
  const { cobranca, perfil, empresa, supabase } = await cobrancaPix(
    cliente,
    id,
  );
  const equipe = perfil.papel !== "cliente";
  const [pagamento, eventos] = await Promise.all([
    lancamentoPix(supabase, cliente, cobranca.pagamento_id),
    equipe
      ? supabase
          .from("pix_eventos")
          .select("origem,evento_id,processado_em")
          .eq("cobranca_id", id)
          .order("processado_em", { ascending: false })
          .limit(20)
      : null,
  ]);
  if (eventos?.error)
    throw new Error("Não foi possível consultar os eventos do Pix.");
  const estado = estadoPix(cobranca);
  const alterado = cobranca.valor !== pagamento.valor;
  const disponivel =
    estado === "pendente" && !alterado && pagamento.status !== "P";
  const base = "/financeiro/" + cliente;
  const url = base + "/pix/" + id;
  return (
    <div className="grid gap-5">
      <div className="page-heading">
        <div>
          <Link href={base}>← Financeiro</Link>
          <h1>Cobrança Pix simulada</h1>
          <p className="muted">
            {empresa.nome_fantasia} · {pagamento.referencia}
          </p>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section
          className="form-card grid content-start gap-4"
          aria-label="Dados da cobrança"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="badge gray">SIMULAÇÃO · NÃO PAGÁVEL</span>
            <span className={"badge " + (estado === "paga" ? "green" : "gray")}>
              {estadosPix[estado]}
            </span>
          </div>
          <h2>{cobranca.descricao}</h2>
          <strong className="text-3xl">{reais(cobranca.valor)}</strong>
          <dl className="grid gap-3">
            <div>
              <dt className="muted">TXID</dt>
              <dd className="font-mono break-all">{cobranca.txid}</dd>
            </div>
            <div>
              <dt className="muted">Expiração</dt>
              <dd>{formatoDataHora(cobranca.expira_em)}</dd>
            </div>
            {cobranca.pago_em && (
              <div>
                <dt className="muted">Confirmada em</dt>
                <dd>{formatoDataHora(cobranca.pago_em)}</dd>
              </div>
            )}
          </dl>
          {estado === "pendente" && alterado && (
            <p className="notice">O valor do lançamento foi alterado.</p>
          )}
          {equipe &&
            (estado === "expirada" || estado === "cancelada" || alterado) &&
            pagamento.status !== "P" && (
              <Link href={base + "/pix/nova?pagamento=" + pagamento.id}>
                Gerar nova simulação
              </Link>
            )}
          {equipe && (
            <ConfirmarPixForm
              cliente={cliente}
              id={id}
              disponivel={disponivel}
            />
          )}
        </section>
        {disponivel && (
          <section className="form-card grid justify-items-start gap-4">
            <h2 className="flex items-center gap-2">
              <QrCode size={18} aria-hidden /> QR Code simulado
            </h2>
            <Image
              src={url + "/qr"}
              unoptimized
              width={208}
              height={208}
              alt="QR Code simulado. Não pagável."
              className="rounded-md bg-white"
            />
            <label className="w-full">
              Código simulado
              <textarea
                rows={3}
                readOnly
                className="font-mono text-xs"
                value={codigoPixSimulado(cobranca)}
              />
            </label>
          </section>
        )}
      </div>
      {equipe && !!eventos?.data.length && (
        <section className="table-card" aria-label="Eventos da cobrança">
          <div className="table-toolbar">
            <h2>Eventos da cobrança</h2>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Evento</th>
                  <th>Origem</th>
                  <th>Recebido em</th>
                </tr>
              </thead>
              <tbody>
                {eventos.data.map((evento) => (
                  <tr key={evento.origem + ":" + evento.evento_id}>
                    <td>
                      <code>{evento.evento_id}</code>
                    </td>
                    <td>
                      {evento.origem === "manual"
                        ? "Simulação pela equipe"
                        : "Webhook do simulador"}
                    </td>
                    <td>{formatoDataHora(evento.processado_em)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
