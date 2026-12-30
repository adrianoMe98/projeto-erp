"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import {
  identificarAbasPhpIpam,
  importarPhpIpam,
  type AbaPhpIpam,
  type ResultadoImportacao,
} from "./actions";

export function ImportacaoPhpIpam({
  clientes,
}: {
  clientes: { id: string; nome: string }[];
}) {
  const form = useRef<HTMLFormElement>(null);
  const [resultado, setResultado] = useState<ResultadoImportacao>();
  const [abas, setAbas] = useState<AbaPhpIpam[]>([]);
  const [aba, setAba] = useState("");
  const [pendente, iniciar] = useTransition();
  const previa =
    resultado && "confirmacao" in resultado ? resultado : undefined;
  const status = previa?.confirmacao.resumo;

  function identificarAbas() {
    if (!form.current) return;
    const dados = new FormData(form.current);
    dados.delete("hosts");
    setAba("");
    setAbas([]);
    setResultado(undefined);
    iniciar(async () => {
      try {
        const resposta = await identificarAbasPhpIpam(dados);
        if ("abas" in resposta) setAbas(resposta.abas);
        else setResultado(resposta);
      } catch {
        setResultado({ erro: "Não foi possível identificar as abas do XLS." });
      }
    });
  }

  function executar(confirmar = false) {
    if (!aba || !form.current || !form.current.reportValidity()) return;
    const dados = new FormData(form.current);
    iniciar(async () => {
      try {
        setResultado(
          await importarPhpIpam(
            dados,
            confirmar ? previa?.confirmacao : undefined,
          ),
        );
      } catch {
        setResultado({
          erro: "A operação não foi concluída. Gere uma nova prévia para conferir o IPAM.",
        });
      }
    });
  }

  return (
    <>
      <form
        ref={form}
        className="form-card"
        onChange={(evento) => {
          setResultado(undefined);
          if (
            evento.target instanceof HTMLInputElement &&
            evento.target.name === "planilha"
          ) {
            setAbas([]);
            setAba("");
          }
        }}
        onSubmit={(evento) => {
          evento.preventDefault();
          executar();
        }}
      >
        <fieldset disabled={pendente} className="grid gap-4 border-0 p-0">
          <div className="ipam-campo">
            <label htmlFor="phpipam-planilha">
              Planilha de endereços do phpIPAM (.xls)
            </label>
            <input
              id="phpipam-planilha"
              name="planilha"
              type="file"
              accept=".xls"
              required
            />
          </div>
          <div className="ipam-campo">
            <label htmlFor="phpipam-hosts">
              Arquivo de hosts (.txt, opcional)
            </label>
            <input id="phpipam-hosts" name="hosts" type="file" accept=".txt" />
          </div>
          <div>
            <button
              className="button secondary"
              type="button"
              onClick={identificarAbas}
            >
              Ler abas do XLS
            </button>
          </div>
          {abas.length > 0 && (
            <>
              <div className="ipam-campo">
                <label htmlFor="phpipam-aba">Aba do phpIPAM</label>
                <select
                  id="phpipam-aba"
                  name="aba"
                  required
                  value={aba}
                  onChange={(evento) => setAba(evento.target.value)}
                >
                  <option value="" disabled>
                    Selecione a aba
                  </option>
                  {abas.map(({ indice, nome, blocos }) => (
                    <option key={indice} value={indice}>
                      {nome} · {blocos} bloco(s)
                    </option>
                  ))}
                </select>
              </div>
              <div className="ipam-campo">
                <label htmlFor="phpipam-cliente">
                  Cliente de destino na tabela padrão
                </label>
                <select
                  key={aba}
                  id="phpipam-cliente"
                  name="cliente"
                  required
                  defaultValue=""
                >
                  <option value="" disabled>
                    Selecione o cliente
                  </option>
                  {clientes.map(({ id, nome }) => (
                    <option key={id} value={id}>
                      {nome}
                    </option>
                  ))}
                </select>
                <Link href="/clientes/importar">Importar clientes no ERP</Link>
              </div>
              <div>
                <button className="button" type="submit">
                  Gerar prévia
                </button>
              </div>
            </>
          )}
        </fieldset>
      </form>

      {pendente && (
        <p role="status">Processando os arquivos e conferindo o IPAM…</p>
      )}
      {resultado && "erro" in resultado && <p role="alert">{resultado.erro}</p>}
      {previa && status && (
        <section
          className="table-card mt-4 p-4"
          aria-labelledby="phpipam-resultado"
        >
          <h2 id="phpipam-resultado">
            {previa.concluida ? "Importação concluída" : "Prévia da importação"}
          </h2>
          <p className="muted">Aba {previa.aba}</p>
          <dl className="mt-3 grid gap-3 sm:grid-cols-3">
            <div>
              <dt>Blocos</dt>
              <dd>
                {status.blocosNovos} novos · {status.blocosExistentes}{" "}
                existentes
              </dd>
            </div>
            <div>
              <dt>Endereços</dt>
              <dd>
                {status.enderecosNovos} novos · {status.enderecosExistentes}{" "}
                existentes
              </dd>
            </div>
            <div>
              <dt>VLANs</dt>
              <dd>
                {status.vlansNovas} novas · {status.vlansExistentes} existentes
              </dd>
            </div>
          </dl>
          <p className="muted mt-3">
            {previa.hostsConciliados} IPs do TXT conciliados com a planilha.{" "}
            {previa.duplicadosConciliados} registros idênticos da planilha
            consolidados. {previa.realocados} endereços direcionados a blocos
            mais específicos.
          </p>
          {previa.hostsDeOutrasAbas > 0 && (
            <p className="muted">
              {previa.hostsDeOutrasAbas} IPs do TXT pertencem a outras abas e
              ficam para os respectivos lotes.
            </p>
          )}
          {previa.hostsAmbiguos > 0 && (
            <p role="status">
              {previa.hostsAmbiguos} IPs do TXT aparecem em mais de uma aba.
              Revise esses hostnames no phpIPAM.
            </p>
          )}
          {previa.foraDosBlocos > 0 && (
            <div role="alert" className="mt-3">
              <p>
                {previa.foraDosBlocos} endereços do TXT sem bloco. Inclua os
                blocos na planilha e gere outra prévia.
              </p>
              <ul className="font-mono">
                {previa.exemplosFora.map((ip) => (
                  <li key={ip}>{ip}</li>
                ))}
              </ul>
            </div>
          )}
          {!previa.concluida && previa.foraDosBlocos === 0 && (
            <button
              className="button mt-4"
              type="button"
              disabled={pendente}
              onClick={() => executar(true)}
            >
              Confirmar importação
            </button>
          )}
        </section>
      )}
    </>
  );
}
