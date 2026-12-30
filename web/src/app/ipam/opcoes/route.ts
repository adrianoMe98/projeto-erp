import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { inventarioDoCliente } from "../dados";

export async function GET(request: Request) {
  const { supabase } = await requireAccess(true);
  const cliente = new URL(request.url).searchParams.get("cliente");
  if (!isUuid(cliente))
    return Response.json({ erro: "Cliente inválido." }, { status: 400 });
  const { secoes, vrfs, vlans } = await inventarioDoCliente(supabase, cliente);
  return Response.json({
    secoes: secoes.map(({ id, nome }) => ({ id, nome })),
    vrfs: vrfs.map(({ id, nome }) => ({ id, nome })),
    vlans: vlans.map(({ id, nome, numero }) => ({
      id,
      nome: numero + " · " + nome,
    })),
  });
}
