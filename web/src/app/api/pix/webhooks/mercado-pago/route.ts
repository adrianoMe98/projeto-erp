import { chaveWebhook } from "@/lib/mercado-pago";
import {
  ambienteMercadoPago,
  registrarOrdem,
} from "@/lib/mercado-pago-servidor";

export async function POST(request: Request) {
  const ambiente = ambienteMercadoPago();
  if (!ambiente) return new Response(null, { status: 404 });
  // O corpo é dispensável. O ID assinado serve para consultar a API do provedor.
  const id = chaveWebhook(request.url, request.headers, ambiente.segredo);
  if (!id) return new Response(null, { status: 401 });
  try {
    const dados = await ambiente.api.consultar(id);
    await registrarOrdem(ambiente, dados, { ordem: id });
    return new Response(null, { status: 200 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
