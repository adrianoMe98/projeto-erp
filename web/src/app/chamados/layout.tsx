import { Workspace } from "@/app/workspace";

export const dynamic = "force-dynamic";

export default function ChamadosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <Workspace area="chamados">{children}</Workspace>;
}
