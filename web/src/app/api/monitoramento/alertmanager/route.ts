import { createHash, timingSafeEqual } from "node:crypto";
import { clienteAuth } from "@/lib/supabase/acessos";
import { lerAlertas } from "@/lib/monitoramento";
import { isUuid } from "@/lib/chamados";
import { supabaseConfig } from "@/lib/config";
import { lerCorpoJson } from "@/lib/http-json";

function hash(valor: string) {
  return createHash("sha256").update(valor).digest();
}

export async function POST(request: Request) {
  const token = process.env.ERP_MONITORAMENTO_TOKEN?.trim();
  const chave = process.env.ERP_MONITORAMENTO_SERVICE_KEY?.trim();
  const config = supabaseConfig();
  if (!config || !token || token.length < 32 || !chave || chave === config.key)
    return new Response(null, { status: 404 });
  const recebido = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(hash(recebido), hash("Bearer " + token)))
    return new Response(null, { status: 401 });
  const equipamentos = new Set(
    (process.env.ERP_MONITORAMENTO_EQUIPAMENTOS ?? "")
      .toLowerCase()
      .split(",")
      .map((id) => id.trim())
      .filter(isUuid),
  );
  const corpo = await lerCorpoJson(request, 65536);
  if (corpo.status !== 200) return new Response(null, { status: corpo.status });
  const alertas = lerAlertas(corpo.dados, equipamentos);
  if (!alertas) return new Response(null, { status: 400 });
  const db = clienteAuth(chave);
  if (!db) return new Response(null, { status: 503 });
  let abertos = 0;
  for (const alerta of alertas) {
    const { data, error } = await db.rpc("monitoramento_abrir_chamado", alerta);
    if (error) return new Response(null, { status: 503 });
    if (data) abertos++;
  }
  return Response.json(
    { abertos },
    { headers: { "Cache-Control": "no-store" } },
  );
}
