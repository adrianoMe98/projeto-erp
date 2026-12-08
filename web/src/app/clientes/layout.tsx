import { Workspace } from "@/app/workspace";

export const dynamic = "force-dynamic";

export default function ClientesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <Workspace area="clientes">{children}</Workspace>;
}
