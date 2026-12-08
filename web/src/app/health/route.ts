import { supabaseConfig } from "@/lib/config";

async function consultar(url: string, chave: string, banco = false) {
  try {
    const resposta = await fetch(url, {
      method: banco ? "POST" : "GET",
      headers: {
        apikey: chave,
        ...(banco && { "Content-Type": "application/json" }),
      },
      body: banco ? "{}" : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    return resposta.ok && (!banco || (await resposta.json()) === true);
  } catch {
    return false;
  }
}

export async function GET() {
  const config = supabaseConfig();
  const [banco, auth] = config
    ? await Promise.all([
        consultar(config.url + "/rest/v1/rpc/erp_health", config.key, true),
        consultar(config.url + "/auth/v1/health", config.key),
      ])
    : [false, false];
  const disponivel = banco && auth;
  return Response.json(
    {
      status: disponivel ? "ok" : "unavailable",
      database: banco ? "ok" : "unavailable",
      auth: auth ? "ok" : "unavailable",
    },
    {
      status: disponivel ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
