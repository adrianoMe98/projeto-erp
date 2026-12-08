import { Workspace } from "@/app/workspace";

export const dynamic = "force-dynamic";

export default function FinanceiroLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <Workspace area="financeiro">{children}</Workspace>;
}
