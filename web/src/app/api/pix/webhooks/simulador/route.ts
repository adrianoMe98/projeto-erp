import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/lib/config";
import type { Database } from "@/lib/database.types";
import { lerEventoPix } from "@/lib/pix";

function responder(dados: object, status: number) {
  return Response.json(dados, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

async function lerCorpo(request: Request) {
  const leitor = request.body?.getReader();
  if (!leitor) return { status: 400 as const };
  const texto = new TextDecoder("utf-8", { fatal: true });
  let conteudo = "";
  let bytes = 0;
  try {
    for (;;) {
      const parte = await leitor.read();
      if (parte.done) break;
      bytes += parte.value.byteLength;
      if (bytes > 4096) {
        await leitor.cancel();
        return { status: 413 as const };
      }
      conteudo += texto.decode(parte.value, { stream: true });
    }
    return {
      status: 200 as const,
      dados: JSON.parse(conteudo + texto.decode()) as unknown,
    };
  } catch {
    return { status: 400 as const };
  } finally {
    leitor.releaseLock();
  }
}

export async function POST(request: Request) {
  const config = supabaseConfig();
  const token = process.env.ERP_PIX_WEBHOOK_TOKEN?.trim();
  const chave = process.env.ERP_PIX_WEBHOOK_SERVICE_KEY?.trim();
  if (!config || !token || !chave || chave === config.key)
    return responder({ error: "simulator_disabled" }, 404);

  const supabase = createClient<Database>(config.url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const habilitado = await supabase.rpc("pix_simulado_habilitado");
  if (habilitado.error)
    return responder({ error: "simulator_unavailable" }, 503);
  if (!habilitado.data) return responder({ error: "simulator_disabled" }, 404);

  const hash = (value: string) => createHash("sha256").update(value).digest();
  if (
    !timingSafeEqual(
      hash(token),
      hash(request.headers.get("X-Simulator-Token") ?? ""),
    )
  )
    return responder({ error: "unauthorized" }, 401);

  const corpo = await lerCorpo(request);
  if (corpo.status !== 200)
    return responder(
      { error: corpo.status === 413 ? "payload_too_large" : "invalid_json" },
      corpo.status,
    );
  const evento = lerEventoPix(corpo.dados);
  if (!evento) return responder({ error: "invalid_event" }, 400);
  const { data, error } = await supabase.rpc("pix_confirmar_webhook", evento);
  if (!error)
    return responder(
      { status: "processed", event_id: evento.p_evento, new: data },
      200,
    );
  switch (error.code) {
    case "55000":
      return responder({ error: "simulator_disabled" }, 404);
    case "P0002":
      return responder({ error: "charge_not_found" }, 404);
    case "23505":
      return responder({ error: "event_conflict" }, 409);
    case "22023":
      return responder({ error: "invalid_confirmation" }, 400);
    default:
      return responder({ error: "simulator_unavailable" }, 503);
  }
}
