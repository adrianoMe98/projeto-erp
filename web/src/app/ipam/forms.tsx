"use client";

import Link from "next/link";
import { useActionState, useId } from "react";
import {
  estadosEndereco,
  estadosRede,
  type EstadoFormularioIpam,
} from "@/lib/ipam";
import type { EnderecoIp, Subrede } from "@/lib/ipam.types";
import { salvarEndereco, salvarSubrede, subdividir } from "./actions";

export type Opcao = { id: string; nome: string };

export function Selecionar({
  nome,
  rotulo,
  opcoes,
  valor,
  vazia,
}: {
  nome: string;
  rotulo: string;
  opcoes: Opcao[];
  valor?: string | null;
  vazia?: string;
}) {
  const id = useId();
  return (
    <div className="ipam-campo">
      <label htmlFor={id}>{rotulo}</label>
      <select
        id={id}
        key={valor ?? ""}
        name={nome}
        defaultValue={valor ?? ""}
        required={!vazia}
      >
        {vazia && <option value="">{vazia}</option>}
        {opcoes.map((item) => (
          <option key={item.id} value={item.id}>
            {item.nome}
          </option>
        ))}
      </select>
    </div>
  );
}

function opcoes(estados: Record<string, string>) {
  return Object.entries(estados).map(([id, nome]) => ({ id, nome }));
}

export function MensagensIpam({ estado }: { estado: EstadoFormularioIpam }) {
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

export function SubredeForm({
  cliente,
  pai,
  rede,
  secoes,
  vrfs,
  equipamentos,
  vlans,
  prefixoInicial,
}: {
  cliente: string;
  pai?: Subrede;
  rede?: Subrede;
  secoes: Opcao[];
  vrfs: Opcao[];
  equipamentos: Opcao[];
  vlans: Opcao[];
  prefixoInicial?: string;
}) {
  const [estado, acao, pendente] = useActionState(
    salvarSubrede.bind(null, cliente, pai?.id ?? null, rede?.id ?? null),
    {},
  );
  const valor = (nome: keyof Subrede) =>
    estado.valores?.[nome] ?? rede?.[nome] ?? "";
  const linkRetorno = rede || pai ? "/ipam/" + (rede ?? pai)?.id : "/ipam";
  return (
    <form action={acao} className="form-card ipam-form">
      <div className="form-grid">
        <label>
          Prefixo
          <input
            className="font-mono"
            name="prefixo"
            defaultValue={valor("prefixo") || prefixoInicial}
            required
            maxLength={49}
            placeholder="2001:db8::/48"
          />
        </label>
        <Selecionar
          nome="status"
          rotulo="Estado"
          opcoes={opcoes(estadosRede)}
          valor={valor("status") || "A"}
        />
        <label>
          Descrição
          <input
            name="descricao"
            defaultValue={valor("descricao")}
            maxLength={200}
          />
        </label>
        <label>
          Gateway
          <input
            className="font-mono"
            name="gateway"
            defaultValue={valor("gateway")}
            maxLength={45}
          />
        </label>
        {!pai && (
          <>
            <Selecionar
              nome="secao_id"
              rotulo="Seção"
              opcoes={secoes}
              valor={valor("secao_id")}
              vazia="Sem seção"
            />
            <Selecionar
              nome="vrf_id"
              rotulo="VRF"
              opcoes={vrfs}
              valor={valor("vrf_id")}
              vazia="Tabela padrão"
            />
          </>
        )}
        <Selecionar
          nome="vlan_id"
          rotulo="VLAN"
          opcoes={vlans}
          valor={valor("vlan_id") || (!rede ? pai?.vlan_id : "")}
          vazia="Sem VLAN"
        />
        <Selecionar
          nome="equipamento_id"
          rotulo="Equipamento"
          opcoes={equipamentos}
          valor={valor("equipamento_id") || (!rede ? pai?.equipamento_id : "")}
          vazia="Sem equipamento"
        />
        <label>
          Interface
          <input
            name="interface"
            defaultValue={valor("interface") || (!rede ? pai?.interface : "")}
            maxLength={100}
          />
        </label>
        <label>
          Localização
          <input
            name="localizacao"
            defaultValue={
              valor("localizacao") || (!rede ? pai?.localizacao : "")
            }
            maxLength={150}
          />
        </label>
      </div>
      <label>
        Observações{" "}
        <textarea
          name="observacoes"
          rows={3}
          defaultValue={valor("observacoes")}
        />
      </label>
      <MensagensIpam estado={estado} />
      <div className="form-footer">
        <Link className="button secondary" href={linkRetorno}>
          Cancelar
        </Link>
        <button disabled={pendente}>Salvar bloco</button>
      </div>
    </form>
  );
}

export function EnderecoForm({
  bloco,
  endereco,
  sugerido,
  reservar,
}: {
  bloco: string;
  endereco?: EnderecoIp;
  sugerido?: string | null;
  reservar?: boolean;
}) {
  const [estado, acao, pendente] = useActionState(
    salvarEndereco.bind(null, bloco, endereco?.id ?? null),
    {},
  );
  const valor = (nome: keyof EnderecoIp) =>
    estado.valores?.[nome] ?? endereco?.[nome] ?? "";
  return (
    <form action={acao} className="form-card ipam-form">
      <div className="form-grid">
        <label>
          Endereço IP
          <input
            className="font-mono"
            name="endereco"
            defaultValue={
              valor("endereco") || (!endereco ? (sugerido ?? "") : "")
            }
            required
            maxLength={45}
          />
        </label>
        <Selecionar
          nome="status"
          rotulo="Estado"
          opcoes={opcoes(estadosEndereco)}
          valor={valor("status") || (reservar ? "R" : "A")}
        />
        {[
          ["hostname", "Hostname", 253],
          ["descricao", "Descrição", 200],
          ["mac_address", "Endereço MAC", 17],
          ["responsavel", "Responsável", 150],
        ].map(([nome, rotulo, max]) => (
          <label key={nome}>
            {rotulo}
            <input
              name={String(nome)}
              defaultValue={valor(nome as keyof EnderecoIp)}
              maxLength={Number(max)}
            />
          </label>
        ))}
      </div>
      <label>
        Observações{" "}
        <textarea
          name="observacoes"
          rows={3}
          defaultValue={valor("observacoes")}
        />
      </label>
      <MensagensIpam estado={estado} />
      <div className="form-footer">
        <Link className="button secondary" href={"/ipam/" + bloco}>
          Cancelar
        </Link>
        <button disabled={pendente}>Salvar endereço</button>
      </div>
    </form>
  );
}

export function SubdivisaoForm({
  bloco,
  bits,
  mascara,
}: {
  bloco: string;
  bits: number;
  mascara: number;
}) {
  const [estado, acao, pendente] = useActionState(
    subdividir.bind(null, bloco),
    {},
  );
  return (
    <form action={acao} className="form-card ipam-form">
      <div className="form-grid">
        <label>
          Novo prefixo (/)
          <input
            type="number"
            className="font-mono"
            name="mascara"
            min={mascara + 1}
            max={bits}
            required
            defaultValue={
              estado.valores?.mascara ??
              Math.min(mascara + (bits === 32 ? 8 : 16), bits)
            }
          />
        </label>
        <label>
          Quantidade de blocos
          <input
            type="number"
            name="quantidade"
            min={1}
            max={256}
            required
            defaultValue={estado.valores?.quantidade ?? 1}
          />
        </label>
      </div>
      <label>
        Descrição dos blocos
        <input
          name="descricao"
          maxLength={200}
          defaultValue={estado.valores?.descricao}
        />
      </label>
      <MensagensIpam estado={estado} />
      {estado.prefixos && (
        <div className="ipam-previa" role="status">
          <h2>Prévia da subdivisão</h2>
          <p>
            {estado.prefixos.length} de {estado.valores?.quantidade} blocos
            solicitados disponíveis.
          </p>
          {!!estado.prefixos.length && (
            <ul>
              {estado.prefixos.map((prefixo) => (
                <li key={prefixo}>{prefixo}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="form-footer">
        <Link className="button secondary" href={"/ipam/" + bloco}>
          Voltar ao bloco
        </Link>
        <button
          name="operacao"
          value="previa"
          className="secondary"
          disabled={pendente}
        >
          Ver prévia
        </button>
        <button name="operacao" value="alocar" disabled={pendente}>
          Alocar blocos
        </button>
      </div>
    </form>
  );
}
