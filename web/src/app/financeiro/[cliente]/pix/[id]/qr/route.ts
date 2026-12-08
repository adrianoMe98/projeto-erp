import QRCode from "qrcode";
import { codigoPixSimulado, estadoPix } from "@/lib/pix";
import { cobrancaPix, lancamentoPix } from "../../dados";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ cliente: string; id: string }> },
) {
  const { cliente, id } = await params;
  const { supabase, cobranca } = await cobrancaPix(cliente, id);
  const pagamento = await lancamentoPix(
    supabase,
    cliente,
    cobranca.pagamento_id,
  );
  if (
    estadoPix(cobranca) !== "pendente" ||
    pagamento.status === "P" ||
    pagamento.valor !== cobranca.valor
  )
    return new Response(null, { status: 404 });
  const svg = await QRCode.toString(codigoPixSimulado(cobranca), {
    type: "svg",
  });
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
