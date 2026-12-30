import Link from "next/link";
import { Plus } from "lucide-react";
import { Paginacao } from "@/app/ipam/componentes";
import { requireAdmin } from "@/lib/auth";
import { papeisErp } from "@/lib/acessos";
import { paginacao } from "@/lib/ipam";

export default async function Usuarios({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; pagina?: string }>;
}) {
  const { supabase, user } = await requireAdmin();
  const filtros = await searchParams;
  const busca =
    typeof filtros.q === "string" ? filtros.q.trim().slice(0, 150) : "";
  const pagina = paginacao(filtros.pagina);
  const tamanho = 25;
  const { data, error } = await supabase.rpc("erp_usuarios", {
    p_busca: busca,
    p_inicio: (pagina - 1) * tamanho,
    p_limite: tamanho,
  });
  if (error) throw new Error("Não foi possível consultar os acessos.");
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Usuários e acessos</h1>
          <p className="muted">Convites, vínculos e papéis do ERP</p>
        </div>
        <Link className="button" href="/usuarios/novo">
          <Plus size={17} aria-hidden /> Convidar usuário
        </Link>
      </div>
      <section className="table-card" aria-label="Usuários">
        <div className="table-toolbar">
          <form action="/usuarios">
            <input
              name="q"
              type="search"
              defaultValue={busca}
              maxLength={150}
              aria-label="Buscar por nome ou e-mail"
              placeholder="Nome ou e-mail"
            />
            <button className="secondary">Buscar</button>
          </form>
        </div>
        {data.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>E-mail</th>
                  <th>Nome</th>
                  <th>Papel</th>
                  <th>Acesso</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {data.map((item) => (
                  <tr key={item.id}>
                    <td>{item.email}</td>
                    <td>{item.nome ?? "—"}</td>
                    <td>{item.papel ? papeisErp[item.papel] : "—"}</td>
                    <td>
                      {item.ativo === null
                        ? "Pendente"
                        : item.ativo
                          ? "Ativo"
                          : "Desativado"}
                    </td>
                    <td>
                      {user.id === item.id ? (
                        <span className="muted">Sua conta</span>
                      ) : (
                        <Link href={"/usuarios/" + item.id}>
                          {item.papel ? "Editar acesso" : "Vincular perfil"}
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <h2>Nenhuma conta encontrada</h2>
          </div>
        )}
        <Paginacao
          pagina={pagina}
          tamanho={tamanho}
          total={data[0]?.total ?? 0}
          href={(n) =>
            "/usuarios?" + new URLSearchParams({ q: busca, pagina: String(n) })
          }
        />
      </section>
    </>
  );
}
