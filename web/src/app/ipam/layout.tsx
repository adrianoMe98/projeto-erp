import { Workspace } from "@/app/workspace";

export const dynamic = "force-dynamic";

export default function IpamLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <Workspace area="ipam">{children}</Workspace>;
}
