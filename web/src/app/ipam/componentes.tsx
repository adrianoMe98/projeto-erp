import Link from "next/link";
import type { Cliente } from "@/lib/database.types";

export function Paginacao({
  pagina,
  tamanho,
  total,
  href,
}: {
  pagina: number;
  tamanho: number;
  total: number;
  href: (pagina: number) => string;
}) {
  if (pagina === 1 && total <= tamanho) return null;
  return (
    <nav className="pagination" aria-label="Paginação dos resultados">
      <span>
        Página {pagina} · {total} resultados
      </span>
      <div>
        {pagina > 1 && <Link href={href(pagina - 1)}>← Anterior</Link>}
        {pagina * tamanho < total && (
          <Link href={href(pagina + 1)}>Próxima →</Link>
        )}
      </div>
    </nav>
  );
}

export function EscolherCliente({
  clientes,
  cliente,
  acao,
  tipo,
  mensagemVazia = "Cadastre um cliente para organizar o inventário e os blocos IP.",
}: {
  clientes: Pick<Cliente, "id" | "nome_fantasia">[];
  cliente?: string;
  acao: string;
  tipo?: string;
  mensagemVazia?: string;
}) {
  if (!clientes.length)
    return (
      <section className="form-card">
        <p>{mensagemVazia}</p>
        <Link href="/clientes/novo">Novo cliente</Link>
      </section>
    );
  return (
    <form action={acao} className="form-card">
      {tipo && <input type="hidden" name="tipo" value={tipo} />}
      <label htmlFor="empresa-ipam">Cliente</label>
      <select
        id="empresa-ipam"
        name="cliente"
        defaultValue={cliente ?? ""}
        required
      >
        <option value="" disabled>
          Selecione uma empresa
        </option>
        {clientes.map((item) => (
          <option key={item.id} value={item.id}>
            {item.nome_fantasia}
          </option>
        ))}
      </select>
      <div className="form-footer">
        <button>Selecionar cliente</button>
      </div>
    </form>
  );
}
