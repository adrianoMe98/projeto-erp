import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { logout } from "@/app/login/actions";

export async function Workspace({
  area,
  children,
}: {
  area: "clientes" | "chamados" | "ipam" | "financeiro";
  children: React.ReactNode;
}) {
  const { perfil } = await requireAccess();
  return (
    <div className="workspace">
      <aside className="sidebar">
        <Link className="brand" href="/clientes">
          ERP<span>GESTÃO E OPERAÇÕES</span>
        </Link>
        <div className="nav-title">ÁREA DE TRABALHO</div>
        <nav aria-label="Área de trabalho">
          <Link
            className={area === "clientes" ? "nav-link active" : "nav-link"}
            href="/clientes"
          >
            <span aria-hidden="true">◉</span>
            <span>
              {perfil.papel === "cliente" ? "Minha empresa" : "Clientes"}
            </span>
          </Link>
          <Link
            className={area === "chamados" ? "nav-link active" : "nav-link"}
            href="/chamados"
          >
            <span aria-hidden="true">▤</span>
            <span>Chamados</span>
          </Link>
          <Link
            className={area === "ipam" ? "nav-link active" : "nav-link"}
            href="/ipam"
          >
            <span aria-hidden="true">▦</span>
            <span>IPAM</span>
          </Link>
          <Link
            className={area === "financeiro" ? "nav-link active" : "nav-link"}
            href="/financeiro"
          >
            <span aria-hidden="true">▧</span>
            <span>Financeiro</span>
          </Link>
        </nav>
      </aside>
      <div className="workspace-main">
        <header className="topbar">
          <span>
            {
              {
                clientes: "Gestão de clientes",
                chamados: "Helpdesk",
                ipam: "Infraestrutura e IPAM",
                financeiro: "Contratos e financeiro",
              }[area]
            }
          </span>
          <div>
            <span className="avatar">
              {perfil.nome.slice(0, 1).toUpperCase()}
            </span>
            <span>{perfil.nome}</span>
            <form action={logout}>
              <button className="text-button">Sair</button>
            </form>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
