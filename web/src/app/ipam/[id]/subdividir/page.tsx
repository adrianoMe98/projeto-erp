import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { buscarBloco } from "../../dados";
import { SubdivisaoForm } from "../../forms";

export default async function Subdividir({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { supabase } = await requireAccess(true);
  const { id } = await params;
  const bloco = await buscarBloco(supabase, id);
  const bits = bloco.prefixo.includes(":") ? 128 : 32;
  const mascara = Number(bloco.prefixo.split("/")[1]);
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href={"/ipam/" + id}>
            ← <code>{bloco.prefixo}</code>
          </Link>
          <h1>Subdividir bloco</h1>
        </div>
      </div>
      {mascara >= bits ? (
        <p className="notice">Este bloco já representa um único endereço.</p>
      ) : (
        <SubdivisaoForm bloco={id} bits={bits} mascara={mascara} />
      )}
    </>
  );
}
