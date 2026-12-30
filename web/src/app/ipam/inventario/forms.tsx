"use client";

import Link from "next/link";
import { useActionState } from "react";
import { tiposEquipamento } from "@/lib/chamados";
import type { TipoInventario } from "@/lib/ipam";
import { gerarVlans, salvarInventario } from "../actions";
import { MensagensIpam, Selecionar, type Opcao } from "../forms";

export function InventarioForm({
  tabela,
  cliente,
  id,
  defaults,
  equipamentos,
}: {
  tabela: TipoInventario;
  cliente: string;
  id: string | null;
  defaults: Record<string, string>;
  equipamentos: Opcao[];
}) {
  const [estado, acao, pendente] = useActionState(
    salvarInventario.bind(null, tabela, cliente, id),
    {},
  );
  const valor = (nome: string) =>
    estado.valores?.[nome] ?? defaults[nome] ?? "";
  return (
    <form action={acao} className="form-card ipam-form">
      <h2>{id ? "Editar cadastro" : "Novo cadastro"}</h2>
      <div className="form-grid">
        <label>
          Nome{" "}
          <input
            name="nome"
            required
            maxLength={100}
            defaultValue={valor("nome")}
          />
        </label>
        {tabela === "equipamentos" && (
          <>
            <Selecionar
              nome="tipo"
              rotulo="Tipo de equipamento"
              valor={valor("tipo") || "R"}
              opcoes={Object.entries(tiposEquipamento).map(([id, nome]) => ({
                id,
                nome,
              }))}
            />
            <label>
              IP de gerência{" "}
              <input
                className="font-mono"
                name="ip_gerencia"
                maxLength={45}
                defaultValue={valor("ip_gerencia")}
              />
            </label>
            {id && (
              <label className="check-label">
                <input
                  type="checkbox"
                  name="ativo"
                  defaultChecked={
                    estado.valores
                      ? valor("ativo") === "on"
                      : valor("ativo") === "true"
                  }
                />{" "}
                Equipamento ativo
              </label>
            )}
          </>
        )}
        {tabela === "vlans" && (
          <>
            <label>
              Número da VLAN{" "}
              <input
                name="numero"
                type="number"
                min={1}
                max={4094}
                required
                defaultValue={valor("numero")}
              />
            </label>
            <Selecionar
              nome="equipamento_id"
              rotulo="Equipamento de origem"
              opcoes={equipamentos}
              valor={valor("equipamento_id")}
              vazia="Sem equipamento"
            />
            <label>
              Interface{" "}
              <input
                name="interface"
                maxLength={100}
                defaultValue={valor("interface")}
              />
            </label>
          </>
        )}
        {tabela === "secoes_ipam" && (
          <label>
            Ordem{" "}
            <input
              name="ordem"
              type="number"
              min={0}
              max={32767}
              required
              defaultValue={valor("ordem") || "0"}
            />
          </label>
        )}
        {tabela === "vrfs" && (
          <label>
            Route Distinguisher{" "}
            <input
              name="route_distinguisher"
              maxLength={50}
              placeholder="65000:100"
              defaultValue={valor("route_distinguisher")}
            />
          </label>
        )}
      </div>
      {(tabela === "vrfs" || tabela === "secoes_ipam") && (
        <label>
          Descrição{" "}
          <input
            name="descricao"
            maxLength={250}
            defaultValue={valor("descricao")}
          />
        </label>
      )}
      <MensagensIpam estado={estado} />
      <div className="form-footer">
        {id && (
          <Link
            className="button secondary"
            href={
              "/ipam/inventario?" +
              new URLSearchParams({ cliente, tipo: tabela })
            }
          >
            Cancelar edição
          </Link>
        )}
        <button disabled={pendente}>Salvar cadastro</button>
      </div>
    </form>
  );
}

export function VlansLoteForm({
  cliente,
  equipamentos,
}: {
  cliente: string;
  equipamentos: Opcao[];
}) {
  const [estado, acao, pendente] = useActionState(
    gerarVlans.bind(null, cliente),
    {},
  );
  return (
    <form action={acao} className="form-card ipam-form">
      <h2>Gerar VLANs em lote</h2>
      <p className="muted">
        A operação aceita até 512 VLANs e preserva os números já cadastrados.
      </p>
      <div className="form-grid">
        <label>
          VLAN inicial{" "}
          <input
            name="inicio"
            type="number"
            min={1}
            max={4094}
            required
            defaultValue={estado.valores?.inicio}
          />
        </label>
        <label>
          VLAN final{" "}
          <input
            name="fim"
            type="number"
            min={1}
            max={4094}
            required
            defaultValue={estado.valores?.fim}
          />
        </label>
        <label>
          Nome base{" "}
          <input
            name="nome"
            required
            maxLength={100}
            defaultValue={estado.valores?.nome}
          />
        </label>
        <Selecionar
          nome="equipamento_id"
          rotulo="Equipamento de origem do lote"
          opcoes={equipamentos}
          valor={estado.valores?.equipamento_id}
          vazia="Sem equipamento"
        />
      </div>
      <MensagensIpam estado={estado} />
      <div className="form-footer">
        <button disabled={pendente}>Gerar VLANs</button>
      </div>
    </form>
  );
}
