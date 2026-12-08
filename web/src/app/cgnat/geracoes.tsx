import { destinosCgnat } from "@/lib/cgnat";
import type { DestinoCgnat } from "@/lib/cgnat.types";
import { formatoDataHora } from "@/lib/chamados";
import { CompartilharRelatorio } from "./forms";

type Linha = {
  id: string;
  plano_nome: string;
  cliente_nome: string;
  destino: DestinoCgnat;
  disponivel_cliente: boolean;
  created_at: string;
};

export function TabelaGeracoesCgnat({
  geracoes,
  equipe,
}: {
  geracoes: Linha[];
  equipe: boolean;
}) {
  if (!geracoes.length)
    return (
      <div className="empty">
        <p>
          {equipe
            ? "Gere a primeira configuração deste plano."
            : "Nenhum relatório CGNAT disponível."}
        </p>
      </div>
    );
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Plano</th>
            <th>Plataforma</th>
            <th>Gerado em</th>
            {equipe && <th>Portal</th>}
            <th>Arquivos</th>
          </tr>
        </thead>
        <tbody>
          {geracoes.map((geracao) => {
            const arquivos = "/cgnat/arquivos/" + geracao.id;
            return (
              <tr key={geracao.id}>
                <td>
                  <strong>{geracao.plano_nome}</strong>
                  <small>{geracao.cliente_nome}</small>
                </td>
                <td>{destinosCgnat[geracao.destino]}</td>
                <td className="whitespace-nowrap">
                  {formatoDataHora(geracao.created_at)}
                </td>
                {equipe && (
                  <td>
                    <span
                      className={
                        "badge " +
                        (geracao.disponivel_cliente ? "green" : "gray")
                      }
                    >
                      {geracao.disponivel_cliente ? "Liberado" : "Restrito"}
                    </span>
                    <CompartilharRelatorio
                      id={geracao.id}
                      disponivel={geracao.disponivel_cliente}
                    />
                  </td>
                )}
                <td>
                  <div className="flex flex-wrap gap-3 whitespace-nowrap">
                    <a href={arquivos + "/pdf"}>Baixar PDF</a>
                    {equipe && <a href={arquivos + "/script"}>Baixar script</a>}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
