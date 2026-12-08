import { Workspace } from "@/app/workspace";

export const dynamic = "force-dynamic";

export default function CgnatLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <Workspace area="cgnat">{children}</Workspace>;
}
