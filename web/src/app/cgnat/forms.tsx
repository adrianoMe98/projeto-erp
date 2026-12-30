"use client";

import Link from "next/link";
import { useActionState } from "react";
import { destinosCgnat } from "@/lib/cgnat";
import type { PlanoCgnat } from "@/lib/cgnat.types";
import {
  compartilharRelatorioCgnat,
  gerarCgnat,
  salvarPlanoCgnat,
  type EstadoCgnat,
} from "./actions";

function Feedback({ estado }: { estado: EstadoCgnat }) {
  return (
    <>
      {estado.erro && (
        <p className="error" role="alert">
          {estado.erro}
        </p>
      )}
      {estado.mensagem && (
        <p className="notice" role="status">
          {estado.mensagem}
        </p>
      )}
    </>
  );
}

export function PlanoCgnatForm({
  plano,
  clientes,
  cliente,
}: {
  plano?: PlanoCgnat;
  clientes?: { id: string; nome_fantasia: string }[];
  cliente?: string;
}) {
  const [estado, acao, pendente] = useActionState(
    salvarPlanoCgnat.bind(null, plano?.id ?? null),
    {},
  );
  const texto = (campo: keyof PlanoCgnat, valor = "") =>
    estado.valores?.[campo] ?? String(plano?.[campo] ?? valor);
  const selecionado = (campo: "ativo" | "incluir_icmp") =>
    estado.valores ? estado.valores[campo] === "on" : (plano?.[campo] ?? true);

  return (
    <form action={acao} className="form-card grid gap-4">
      <div className="form-grid">
        {!plano && (
          <div className="grid content-start gap-2">
            <label htmlFor="cgnat-cliente">Cliente</label>
            <select
              id="cgnat-cliente"
              key={estado.valores?.cliente_id ?? cliente ?? ""}
              name="cliente_id"
              defaultValue={estado.valores?.cliente_id ?? cliente ?? ""}
              required
            >
              <option value="">Selecione um cliente</option>
              {clientes?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome_fantasia}
                </option>
              ))}
            </select>
          </div>
        )}
        <label>
          Nome do plano
          <input
            name="nome"
            defaultValue={texto("nome")}
            maxLength={120}
            required
          />
        </label>
      </div>
      <div className="form-grid">
        <label>
          Rede privada (RFC 6598)
          <input
            className="font-mono"
            name="rede_privada"
            defaultValue={texto("rede_privada")}
            placeholder="100.64.0.0/24"
            maxLength={43}
            required
          />
        </label>
        <label>
          Rede pública (IPv4)
          <input
            className="font-mono"
            name="rede_publica"
            defaultValue={texto("rede_publica")}
            placeholder="203.0.113.0/29"
            maxLength={43}
            required
          />
        </label>
        <label>
          Porta inicial
          <input
            className="font-mono"
            name="porta_inicial"
            type="number"
            min={1}
            max={65535}
            defaultValue={texto("porta_inicial", "1024")}
            required
          />
        </label>
        <label>
          Porta final
          <input
            className="font-mono"
            name="porta_final"
            type="number"
            min={1}
            max={65535}
            defaultValue={texto("porta_final", "65535")}
            required
          />
        </label>
        <label>
          Portas por assinante
          <input
            className="font-mono"
            name="portas_por_assinante"
            type="number"
            min={64}
            max={64512}
            defaultValue={texto("portas_por_assinante", "512")}
            required
          />
        </label>
        <label>
          Limite de assinantes
          <input
            className="font-mono"
            name="limite_assinantes"
            type="number"
            min={1}
            max={4096}
            defaultValue={texto("limite_assinantes")}
          />
          <small className="muted">
            Em branco, usa os hosts da rede privada.
          </small>
        </label>
        <label>
          Interface de saída
          <input
            className="font-mono"
            name="interface_saida"
            defaultValue={texto("interface_saida", "WAN")}
            maxLength={32}
            required
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-5">
        <label className="check-label m-0!">
          <input
            name="incluir_icmp"
            type="checkbox"
            defaultChecked={selecionado("incluir_icmp")}
          />{" "}
          Incluir ICMP
        </label>
        <label className="check-label m-0!">
          <input
            name="ativo"
            type="checkbox"
            defaultChecked={selecionado("ativo")}
          />{" "}
          Ativo
        </label>
      </div>
      <label>
        Observações internas
        <textarea
          name="observacoes"
          rows={3}
          maxLength={4000}
          defaultValue={texto("observacoes")}
        />
      </label>
      <Feedback estado={estado} />
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <Link
          className="button secondary"
          href={plano ? "/cgnat/" + plano.id : "/cgnat"}
        >
          Cancelar
        </Link>
        <button disabled={pendente}>
          {pendente ? "Salvando…" : "Salvar plano"}
        </button>
      </div>
    </form>
  );
}

export function GeracaoCgnatForm({ plano }: { plano: string }) {
  const [estado, acao, pendente] = useActionState(
    gerarCgnat.bind(null, plano),
    {},
  );
  return (
    <form action={acao} className="form-card grid gap-4">
      <h2>Gerar configuração</h2>
      <div className="grid gap-2">
        <label htmlFor="cgnat-plataforma">Plataforma</label>
        <select
          id="cgnat-plataforma"
          name="destino"
          defaultValue="routeros7"
          required
        >
          {Object.entries(destinosCgnat).map(([id, nome]) => (
            <option key={id} value={id}>
              {nome}
            </option>
          ))}
          <option value="todos">Todas as plataformas</option>
        </select>
      </div>
      <label className="check-label m-0!">
        <input name="disponivel_cliente" type="checkbox" /> Liberar PDF no
        portal do cliente
      </label>
      <Feedback estado={estado} />
      <div>
        <button disabled={pendente}>
          {pendente ? "Gerando…" : "Gerar arquivos"}
        </button>
      </div>
    </form>
  );
}

export function CompartilharRelatorio({
  id,
  disponivel,
}: {
  id: string;
  disponivel: boolean;
}) {
  const [estado, acao, pendente] = useActionState(
    compartilharRelatorioCgnat.bind(null, id, !disponivel),
    {},
  );
  return (
    <form action={acao} className="inline-flex items-center gap-2">
      <button className="text-button" disabled={pendente}>
        {disponivel ? "Revogar PDF" : "Liberar PDF"}
      </button>
      <Feedback estado={estado} />
    </form>
  );
}
