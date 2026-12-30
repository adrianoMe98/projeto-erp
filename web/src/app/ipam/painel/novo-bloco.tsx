"use client";

import type { Cliente } from "@/lib/database.types";
import { calcularCidr } from "@/lib/cidr";
import { Boxes, Calculator, Info } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { criarBlocoPainel } from "../actions";
import { MensagensIpam, Selecionar, type Opcao } from "../forms";
import { DialogIpam } from "./dialog";

type Inventario = { secoes: Opcao[]; vrfs: Opcao[]; vlans: Opcao[] };

export function NovoBloco({
  clientes,
  clienteInicial,
  fechar,
}: {
  clientes: Pick<Cliente, "id" | "nome_fantasia">[];
  clienteInicial?: string;
  fechar: string;
}) {
  const router = useRouter();
  const [estado, acao, pendente] = useActionState(
    criarBlocoPainel.bind(null, fechar),
    {},
  );
  const [prefixo, setPrefixo] = useState("");
  const [cliente, setCliente] = useState(
    clienteInicial ?? (clientes.length === 1 ? clientes[0].id : ""),
  );
  const [fatiar, setFatiar] = useState(false);
  const [opcoes, setOpcoes] = useState<{
    cliente: string;
    dados: Inventario | null;
  }>();
  const calculo = calcularCidr(prefixo);
  const fatiavel = !!calculo && calculo.fatias >= 2 && calculo.fatias <= 256;
  const dados = opcoes?.cliente === cliente ? opcoes.dados : undefined;
  const carregando = !!cliente && dados === undefined;

  useEffect(() => {
    if (!cliente) return;
    const abort = new AbortController();
    fetch("/ipam/opcoes?" + new URLSearchParams({ cliente }), {
      signal: abort.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error("Falha ao carregar opções");
        return res.json() as Promise<Inventario>;
      })
      .then((inventario) => setOpcoes({ cliente, dados: inventario }))
      .catch(() => {
        if (!abort.signal.aborted) setOpcoes({ cliente, dados: null });
      });
    return () => abort.abort();
  }, [cliente]);

  return (
    <DialogIpam
      titulo="Novo bloco IP"
      classe="ipam-novo-dialog"
      fechar={() => router.replace(fechar, { scroll: false })}
    >
      {clientes.length ? (
        <form action={acao}>
          <div className="grid gap-5 md:grid-cols-[1.1fr_1fr]">
            <div className="grid content-start gap-4">
              <label>
                Prefixo CIDR
                <input
                  className="font-mono"
                  name="prefixo"
                  value={prefixo}
                  onChange={(event) => {
                    setPrefixo(event.target.value);
                    if (
                      fatiar &&
                      !(calcularCidr(event.target.value)?.fatias ?? 0)
                    )
                      setFatiar(false);
                  }}
                  placeholder="10.20.0.0/22"
                  maxLength={49}
                  required
                />
              </label>
              <label>
                Cliente
                <select
                  name="cliente"
                  required
                  value={cliente}
                  onChange={(event) => setCliente(event.target.value)}
                >
                  <option value="" disabled>
                    Selecione a empresa
                  </option>
                  {clientes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nome_fantasia}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset
                key={cliente}
                disabled={!dados}
                className="grid grid-cols-2 gap-3"
              >
                <Selecionar
                  nome="secao_id"
                  rotulo="Seção"
                  opcoes={dados?.secoes ?? []}
                  valor={estado.valores?.secao_id}
                  vazia="Sem seção"
                />
                <Selecionar
                  nome="vrf_id"
                  rotulo="VRF"
                  opcoes={dados?.vrfs ?? []}
                  valor={estado.valores?.vrf_id}
                  vazia="Tabela padrão"
                />
                <label>
                  Finalidade
                  <input
                    name="descricao"
                    defaultValue={estado.valores?.descricao}
                    placeholder="Pool PPPoE"
                    maxLength={200}
                  />
                </label>
                <Selecionar
                  nome="vlan_id"
                  rotulo="VLAN"
                  opcoes={dados?.vlans ?? []}
                  valor={estado.valores?.vlan_id}
                  vazia="Sem VLAN"
                />
              </fieldset>
              {carregando && (
                <p role="status" className="muted">
                  Carregando inventário…
                </p>
              )}
              {dados === null && (
                <p role="alert" className="error">
                  Não foi possível carregar o inventário. Selecione novamente o
                  cliente.
                </p>
              )}
              <label className="ipam-switch-label">
                <input
                  type="checkbox"
                  role="switch"
                  name="fatiar"
                  checked={fatiavel && fatiar}
                  disabled={!fatiavel}
                  onChange={(event) => setFatiar(event.target.checked)}
                />
                <span>
                  Fatiar automaticamente em sub-redes /24
                  <small>IPv4 de /16 a /23, até 256 sub-redes.</small>
                </span>
              </label>
              <MensagensIpam estado={estado} />
            </div>
            <section className="ipam-calculadora" aria-label="Prévia CIDR">
              <h3 className="flex items-center gap-2">
                <Calculator size={18} aria-hidden /> Calculadora CIDR
              </h3>
              {calculo ? (
                <>
                  <dl>
                    {[
                      ["Endereço de rede", calculo.rede],
                      ["Primeiro host", calculo.primeiroHost],
                      ["Último host", calculo.ultimoHost],
                      ["Broadcast", calculo.broadcast ?? "—"],
                      ["Máscara", calculo.mascara],
                      [
                        "Hosts utilizáveis",
                        calculo.utilizaveis.toLocaleString("pt-BR"),
                      ],
                    ].map(([nome, valor]) => (
                      <div key={nome}>
                        <dt>{nome}</dt>
                        <dd>{valor}</dd>
                      </div>
                    ))}
                  </dl>
                  {fatiavel && (
                    <p className="ipam-tag ipam-tag-accent">
                      <Boxes size={13} aria-hidden /> {calculo.fatias} sub-redes
                      /24 {fatiar ? "serão geradas" : "possíveis"}
                    </p>
                  )}
                </>
              ) : (
                <p className="muted flex items-start gap-2">
                  <Info size={16} className="shrink-0" aria-hidden />{" "}
                  {prefixo
                    ? "Informe um prefixo válido."
                    : "Digite um prefixo IPv4 ou IPv6 para calcular a faixa."}
                </p>
              )}
            </section>
          </div>
          <div className="form-footer">
            <button
              type="button"
              className="secondary"
              onClick={() => router.replace(fechar, { scroll: false })}
            >
              Cancelar
            </button>
            <button disabled={pendente || !dados || !calculo}>
              {pendente ? "Salvando…" : "Salvar bloco"}
            </button>
          </div>
        </form>
      ) : (
        <p className="muted">
          Cadastre um cliente para organizar o inventário e os blocos IP.
        </p>
      )}
    </DialogIpam>
  );
}
