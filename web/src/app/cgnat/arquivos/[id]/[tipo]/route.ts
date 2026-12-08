import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { gerarPdfCgnat } from "@/lib/cgnat-pdf";
import { renderizarScriptCgnat } from "@/lib/cgnat-scripts";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; tipo: string }> },
) {
  const { id, tipo } = await params;
  if (!isUuid(id) || (tipo !== "script" && tipo !== "pdf"))
    return new Response(null, { status: 404 });

  const { supabase, perfil } = await requireAccess();
  const script = tipo === "script";
  if (script && perfil.papel === "cliente")
    return new Response(null, { status: 403 });

  const { data, error } = await supabase
    .from("cgnat_geracoes")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) return new Response(null, { status: 502 });
  if (!data) return new Response(null, { status: 404 });

  const extensao = script
    ? data.destino.startsWith("routeros")
      ? "rsc"
      : "sh"
    : "pdf";
  const corpo = script
    ? renderizarScriptCgnat(data)
    : new Uint8Array(await gerarPdfCgnat(data));
  return new Response(corpo, {
    headers: {
      "Content-Type": script ? "text/plain; charset=utf-8" : "application/pdf",
      "Content-Disposition":
        'attachment; filename="cgnat-' + id + "." + extensao + '"',
      "Cache-Control": "private, no-store",
    },
  });
}
