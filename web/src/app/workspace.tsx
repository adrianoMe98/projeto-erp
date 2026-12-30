import Link from "next/link";
import {
  Boxes,
  ChevronRight,
  CircleDollarSign,
  LogOut,
  Network,
  Router,
  ShieldCheck,
  Tickets,
  Users,
} from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { logout } from "@/app/login/actions";
import { AlternarTema } from "./tema";
import { BuscaGlobal, RecolherMenu } from "./workspace-controles";

export async function Workspace({
  area,
  children,
}: {
  area: "clientes" | "chamados" | "ipam" | "financeiro" | "cgnat" | "usuarios";
  children: React.ReactNode;
}) {
  const { perfil } = await requireAccess();
  const links = [
    {
      id: "clientes",
      nome: perfil.papel === "cliente" ? "Minha empresa" : "Clientes",
      Icone: Users,
    },
    { id: "chamados", nome: "Chamados", Icone: Tickets },
    { id: "ipam", nome: "IPAM", Icone: Network },
    { id: "cgnat", nome: "CGNAT", Icone: Router },
    { id: "financeiro", nome: "Financeiro", Icone: CircleDollarSign },
    ...(perfil.papel === "admin"
      ? [{ id: "usuarios", nome: "Usuários", Icone: ShieldCheck }]
      : []),
  ];
  const titulo = {
    clientes: "Gestão de clientes",
    chamados: "Helpdesk",
    ipam: "Infraestrutura e IPAM",
    financeiro: "Contratos e financeiro",
    cgnat: "CGNAT",
    usuarios: "Usuários e acessos",
  }[area];

  return (
    <div className="workspace">
      <a className="sr-only skip-link" href="#conteudo-principal">
        Ir para o conteúdo principal
      </a>
      <aside className="sidebar">
        <div className="sidebar-heading">
          <Link className="workspace-brand" aria-label="ERP" href="/clientes">
            <span className="brand-icon">
              <Boxes size={20} aria-hidden />
            </span>
            <span className="brand-text">
              <strong>ERP</strong>
              <small>GESTÃO E OPERAÇÕES</small>
            </span>
          </Link>
          <RecolherMenu />
        </div>
        <div className="nav-title">ÁREA DE TRABALHO</div>
        <nav id="menu-workspace" aria-label="Área de trabalho">
          {links.map(({ id, nome, Icone }) => (
            <Link
              key={id}
              className={id === area ? "nav-link active" : "nav-link"}
              href={"/" + id}
              aria-current={id === area ? "page" : undefined}
              aria-label={nome}
              title={nome}
            >
              <Icone size={18} aria-hidden />
              <span>{nome}</span>
            </Link>
          ))}
        </nav>
      </aside>
      <div className="workspace-main">
        <header className="topbar">
          <div className="topbar-breadcrumb">
            <span>Área de trabalho</span>
            <ChevronRight size={14} aria-hidden />
            <strong>{titulo}</strong>
          </div>
          <div className="topbar-tools">
            <BuscaGlobal />
            <AlternarTema />
            <span className="topbar-account">
              <span className="avatar" aria-hidden>
                {perfil.nome.slice(0, 1).toUpperCase()}
              </span>
              <span>{perfil.nome}</span>
            </span>
            <form action={logout}>
              <button
                className="icon-button sair"
                aria-label="Sair"
                title="Sair"
              >
                <LogOut size={16} aria-hidden />
                <span>Sair</span>
              </button>
            </form>
          </div>
        </header>
        <main id="conteudo-principal" className="content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
