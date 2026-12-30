import { Workspace } from "@/app/workspace";

export const dynamic = "force-dynamic";
export default function UsuariosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <Workspace area="usuarios">{children}</Workspace>;
}
