import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { logout } from "@/app/login/actions";

export async function Workspace({
  area,
  children,
}: {
  area: "clientes" | "chamados";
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
        </nav>
      </aside>
      <div className="workspace-main">
        <header className="topbar">
          <span>{area === "chamados" ? "Helpdesk" : "Gestão de clientes"}</span>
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
