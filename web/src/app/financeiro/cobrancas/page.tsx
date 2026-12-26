import Link from "next/link";
import { Paginacao } from "@/app/ipam/componentes";
import { listarClientes } from "@/app/ipam/dados";
import { requireAccess } from "@/lib/auth";
import { isUuid } from "@/lib/chamados";
import {
  competenciaMensal,
  estadosCarteira,
  linkLembrete,
  mensagemCobranca,
} from "@/lib/cobrancas";
import { dataBrasileira, dataRecife, reais } from "@/lib/financeiro";
import type {
  EstadoCarteira,
  LinhaCarteira,
  Lembrete,
} from "@/lib/financeiro.types";
import { ambienteMercadoPago } from "@/lib/mercado-pago-servidor";
import { RegistrarLembrete } from "./registrar";
import { paginacao } from "@/lib/ipam";
import {
  chaveRecebimento,
  configuracaoTelegram,
  pixDoServidor,
} from "@/lib/lembretes";
import { FormChave } from "./preferencias";
import { GerarMensalidades } from "./gerar";

const rota = "/financeiro/cobrancas";

function AcoesLembrete({
  item,
  contato,
  chave,
}: {
  item: LinhaCarteira;
  contato?: Lembrete;
  chave: string | null;
}) {
  if (item.estado === "pago" || !item.cliente_ativo) return null;
  const perfil = "/financeiro/" + item.cliente_id + "/perfil";
  const pix = item.forma_pagamento === "PIX";
  const resultado = {
    reservado: "Sem confirmação",
    aceito: "Aceito pelo Telegram",
    recusado: "Recusado pelo Telegram",
    incerto: "Envio incerto",
  };
  const texto = mensagemCobranca(
    { ...item, estado: item.estado },
    pix && chave ? chave : undefined,
  );
  const whatsapp =
    item.whatsapp_cobranca &&
    linkLembrete("whatsapp", item.whatsapp_cobranca, texto);
  const telegram =
    contato?.telegram_cobranca &&
    linkLembrete("telegram", contato.telegram_cobranca, texto);

  return (
    <div className="grid gap-1">
      {contato?.resultado && contato.ultimo_dia && (
        <small>
          {resultado[contato.resultado]} em {dataBrasileira(contato.ultimo_dia)}
        </small>
      )}
      {contato?.avisos && item.recorrente && (
        <Link href={perfil}>
          Telegram · {contato.avisos} avisos configurados
        </Link>
      )}
      {pix && !chave ? (
        <a href="#lembretes">Chave Pix pendente</a>
      ) : !whatsapp && !telegram ? (
        <Link href={perfil}>Configurar contatos</Link>
      ) : (
        <details>
          <summary className="cursor-pointer font-semibold">
            Revisar lembrete
          </summary>
          <div className="mt-2 grid gap-2 md:w-60">
            <span className="whitespace-pre-line wrap-anywhere">{texto}</span>
            <small>
              Confira o destinatário e confirme o envio no aplicativo.
            </small>
            {whatsapp && (
              <a href={whatsapp} target="_blank" rel="noopener noreferrer">
                Abrir WhatsApp
              </a>
            )}
            {telegram && (
              <a href={telegram} target="_blank" rel="noopener noreferrer">
                Abrir Telegram
              </a>
            )}
            <RegistrarLembrete
              pagamento={item.id}
              whatsapp={!!whatsapp}
              telegram={!!telegram}
            />
          </div>
        </details>
      )}
    </div>
  );
}

export default async function Cobrancas({
  searchParams,
}: {
  searchParams: Promise<{
    mes?: string;
    cliente?: string;
    estado?: string;
    pagina?: string;
  }>;
}) {
  const { supabase, perfil } = await requireAccess(true);
  const filtros = await searchParams;
  const mes =
    competenciaMensal(filtros.mes) ?? dataRecife().slice(0, 7) + "-01";
  const competencia = mes.slice(0, 7);
  const cliente = isUuid(filtros.cliente) ? filtros.cliente : "";
  const estado =
    typeof filtros.estado === "string" &&
    Object.hasOwn(estadosCarteira, filtros.estado)
      ? (filtros.estado as EstadoCarteira)
      : "";
  const pagina = paginacao(filtros.pagina);
  const tamanho = 20;
  let consulta = supabase
    .from("financeiro_carteira")
    .select("*", { count: "exact" })
    .eq("mes", mes);
  if (cliente) consulta = consulta.eq("cliente_id", cliente);
  if (estado) consulta = consulta.eq("estado", estado);
  const [lancamentos, totais, clientes, chave] = await Promise.all([
    consulta
      .order("data_vencimento")
      .order("id")
      .range((pagina - 1) * tamanho, pagina * tamanho - 1),
    supabase.rpc("financeiro_totais_mes", {
      p_mes: mes,
      p_cliente: cliente || undefined,
    }),
    listarClientes(supabase),
    chaveRecebimento(supabase),
  ]);
  if (lancamentos.error || totais.error)
    throw new Error("Não foi possível consultar as cobranças mensais.");
  const lembretes = await supabase.rpc("financeiro_lembretes", {
    p_pagamentos: lancamentos.data.map((item) => item.id),
  });
  if (lembretes.error)
    throw new Error("Não foi possível consultar os lembretes.");
  const idsPagina = [
    ...new Set(lancamentos.data.map((item) => item.cliente_id)),
  ];
  const candidatos =
    ambienteMercadoPago() && idsPagina.length
      ? await supabase
          .from("clientes")
          .select("id")
          .in("id", idsPagina)
          .ilike("email", "%@example.test")
          .eq("ativo", true)
      : null;
  const empresasTeste = new Set(candidatos?.data?.map((c) => c.id));
  const contatos = new Map(
    lembretes.data.map((item) => [item.pagamento_id, item]),
  );
  const totaisPorEstado = new Map(
    totais.data.map((item) => [item.estado, item]),
  );
  const link = (status: string, p = 1) =>
    rota +
    "?" +
    new URLSearchParams({
      mes: competencia,
      cliente,
      estado: status,
      pagina: String(p),
    });

  return (
    <>
      <div className="page-heading">
        <h1>Cobranças mensais</h1>
        <div className="financeiro-acoes">
          <Link
            className="button secondary"
            href={
              "/financeiro/painel?" +
              new URLSearchParams({ mes: competencia, cliente })
            }
          >
            Painel financeiro
          </Link>
          <Link className="button secondary" href="/financeiro">
            Clientes e contratos
          </Link>
        </div>
      </div>
      <div className="financeiro-secoes">
        <section className="form-card grid gap-4" aria-label="Competência">
          <form action={rota} className="grid items-end gap-3 md:grid-cols-4">
            <label>
              Competência
              <input
                type="month"
                name="mes"
                defaultValue={competencia}
                required
              />
            </label>
            <label>
              Empresa
              <select name="cliente" defaultValue={cliente}>
                <option value="">Todas as empresas</option>
                {clientes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome_fantasia}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Situação
              <select name="estado" defaultValue={estado}>
                <option value="">Todas as situações</option>
                {Object.entries(estadosCarteira).map(([id, nome]) => (
                  <option key={id} value={id}>
                    {nome}
                  </option>
                ))}
              </select>
            </label>
            <button className="secondary mb-2">Filtrar</button>
          </form>
          <GerarMensalidades
            key={mes + cliente}
            mes={competencia}
            cliente={cliente}
          />
        </section>
        <section
          aria-label="Resumo das cobranças"
          className="carteira-totais grid grid-cols-2 gap-3 xl:grid-cols-4"
        >
          {Object.entries(estadosCarteira).map(([id, nome]) => {
            const total = totaisPorEstado.get(id as EstadoCarteira);
            return (
              <Link key={id} className="form-card grid gap-1" href={link(id)}>
                <span className="muted">{nome}</span>
                <strong className="text-xl">
                  {reais(Number(total?.valor ?? 0))}
                </strong>
                <span>
                  {total?.quantidade ?? 0}{" "}
                  {total?.quantidade === 1 ? "lançamento" : "lançamentos"}
                </span>
              </Link>
            );
          })}
        </section>
        <section
          className="form-card grid gap-2"
          id="lembretes"
          aria-label="Lembretes de pagamento"
        >
          <div className="financeiro-acoes">
            <h2 className="m-0">Lembretes de pagamento</h2>
            <span className={chave ? "badge green" : "badge gray"}>
              {chave ? "Pix configurado" : "Chave Pix pendente"}
            </span>
            <span className="badge gray">
              {configuracaoTelegram() ? "Bot configurado" : "Bot desligado"}
            </span>
          </div>
          <p className="muted m-0 text-sm">
            Cadastre os contatos autorizados no perfil financeiro. Revise cada
            mensagem e confirme o envio no WhatsApp ou Telegram.
            {cliente && (
              <>
                {" "}
                <Link href={"/financeiro/" + cliente + "/perfil"}>
                  Editar contatos e agendamento
                </Link>
              </>
            )}
          </p>
          {chave && perfil.papel === "admin" && (
            <details>
              <summary className="cursor-pointer text-sm font-semibold">
                Conferir chave Pix
              </summary>
              <p className="mt-2 mb-0 wrap-anywhere">{chave}</p>
            </details>
          )}
          {pixDoServidor() ? (
            <small>
              {chave
                ? "A chave é gerenciada pelo servidor."
                : "Revise a chave Pix no servidor. Use uma chave aleatória, e-mail ou telefone com DDI."}
            </small>
          ) : perfil.papel === "admin" ? (
            <details>
              <summary className="cursor-pointer text-sm font-semibold">
                {chave ? "Alterar chave Pix" : "Cadastrar chave Pix"}
              </summary>
              <FormChave cadastrada={!!chave} />
            </details>
          ) : (
            !chave && (
              <small>Peça ao administrador para cadastrar a chave Pix.</small>
            )
          )}
        </section>
        <section className="table-card" aria-label="Lançamentos do mês">
          {lancamentos.data.length ? (
            <div className="table-scroll">
              <table className="carteira">
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Referência</th>
                    <th>Valor</th>
                    <th>Vencimento</th>
                    <th>Pagamento</th>
                    <th>Situação</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {lancamentos.data.map((item) => (
                    <tr key={item.id}>
                      <td data-coluna="Empresa">
                        <Link href={"/financeiro/" + item.cliente_id}>
                          {item.nome_fantasia}
                        </Link>
                      </td>
                      <td data-coluna="Referência">
                        {item.referencia}
                        {item.recorrente && (
                          <small className="block muted">Mensalidade</small>
                        )}
                      </td>
                      <td data-coluna="Valor">{reais(item.valor)}</td>
                      <td data-coluna="Vencimento">
                        {dataBrasileira(item.data_vencimento)}
                      </td>
                      <td data-coluna="Pagamento">
                        {item.data_pagamento
                          ? dataBrasileira(item.data_pagamento)
                          : "—"}
                      </td>
                      <td data-coluna="Situação">
                        <span
                          className={
                            item.estado === "pago"
                              ? "badge green"
                              : "badge gray"
                          }
                        >
                          {estadosCarteira[item.estado]}
                        </span>
                      </td>
                      <td data-coluna="Ações">
                        <div className="financeiro-acoes">
                          <Link
                            href={`/financeiro/${item.cliente_id}/pagamento?editar=${item.id}`}
                          >
                            Editar lançamento
                          </Link>
                          <Link
                            href={`/financeiro/${item.cliente_id}/lembretes`}
                          >
                            Histórico de lembretes
                          </Link>
                          {item.forma_pagamento === "PIX" &&
                            empresasTeste.has(item.cliente_id) && (
                              <Link
                                href={`/financeiro/${item.cliente_id}/mercado-pago?pagamento=${item.id}`}
                              >
                                Pix de teste
                              </Link>
                            )}
                          <AcoesLembrete
                            item={item}
                            contato={contatos.get(item.id)}
                            chave={chave}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              <h2>Nenhum lançamento para esta seleção</h2>
            </div>
          )}
          <Paginacao
            pagina={pagina}
            tamanho={tamanho}
            total={lancamentos.count ?? 0}
            href={(p) => link(estado, p)}
          />
        </section>
      </div>
    </>
  );
}
