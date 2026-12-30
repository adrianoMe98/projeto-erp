import { isIP } from "node:net";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import { buscarBloco } from "../../dados";
import { EnderecoForm } from "../../forms";

export default async function EditarEndereco({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ editar?: string; ip?: string; estado?: string }>;
}) {
  const { supabase } = await requireAccess(true);
  const { id } = await params;
  const { editar, ip, estado } = await searchParams;
  const bloco = await buscarBloco(supabase, id);
  if (editar && !isUuid(editar)) notFound();
  const [registro, utilizacao] = await Promise.all([
    editar
      ? supabase
          .from("enderecos_ip")
          .select("*")
          .eq("id", editar)
          .eq("subrede_id", id)
          .maybeSingle()
      : null,
    editar ? null : supabase.rpc("ipam_utilizacao", { p_id: id }).single(),
  ]);
  if (registro?.error || utilizacao?.error)
    throw new Error("Não foi possível consultar os endereços.");
  if (editar && !registro?.data) notFound();
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href={"/ipam/" + id}>
            ← <code>{bloco.prefixo}</code>
          </Link>
          <h1>{editar ? "Editar endereço IP" : "Cadastrar endereço IP"}</h1>
        </div>
      </div>
      {bloco.status === "C" ? (
        <p className="notice">
          Cadastre os endereços no bloco filho correspondente.
        </p>
      ) : (
        <EnderecoForm
          bloco={id}
          endereco={registro?.data ?? undefined}
          sugerido={
            typeof ip === "string" && isIP(ip)
              ? ip
              : utilizacao?.data?.proximo_ip
          }
          reservar={estado === "R"}
        />
      )}
    </>
  );
}
