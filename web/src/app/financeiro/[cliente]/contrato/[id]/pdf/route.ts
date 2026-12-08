import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { bucketContratos, nomeArquivoPdf } from "@/lib/financeiro";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ cliente: string; id: string }> },
) {
  const { supabase } = await requireAccess();
  const { cliente, id } = await params;
  if (!isUuid(cliente) || !isUuid(id))
    return new Response(null, { status: 404 });
  const { data: contrato, error } = await supabase
    .from("contratos")
    .select("arquivo_pdf,arquivo_nome")
    .eq("id", id)
    .eq("cliente_id", cliente)
    .maybeSingle();
  if (error) return new Response(null, { status: 502 });
  if (!contrato?.arquivo_pdf) return new Response(null, { status: 404 });
  const { data, error: erroArquivo } = await supabase.storage
    .from(bucketContratos)
    .download(contrato.arquivo_pdf);
  if (erroArquivo || !data) return new Response(null, { status: 404 });
  const nome = encodeURIComponent(
    nomeArquivoPdf(contrato.arquivo_nome ?? ""),
  ).replace(
    /[!'()*]/g,
    (letra) => "%" + letra.charCodeAt(0).toString(16).toUpperCase(),
  );
  return new Response(data, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition":
        "attachment; filename=\"contrato-assinado.pdf\"; filename*=UTF-8''" +
        nome,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
