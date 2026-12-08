import type { GeracaoCgnat } from "./cgnat.types";

function comentario(valor: string) {
  return valor.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").replace(/\\/g, "/");
}

function routerOs(geracao: GeracaoCgnat, sufixo: string) {
  const { destino, plano_id, plano_nome, dados, mapeamentos } = geracao;
  const versao = destino === "routeros6" ? "6" : "7";
  const cadeia = "ERP-CGNAT-" + sufixo;
  const tag = "ERP-CGNAT:" + plano_id;
  const linhas = [
    "# ERP - CGNAT determinístico - RouterOS " + versao,
    "# Plano: " + comentario(plano_nome),
    "/ip firewall nat",
    'remove [find where comment~"^' + tag + ' "]',
    "add chain=srcnat action=jump jump-target=" +
      cadeia +
      " src-address=" +
      dados.rede_privada +
      ' out-interface="' +
      dados.interface_saida +
      '" comment="' +
      tag +
      ' JUMP"',
  ];
  for (const {
    ip_privado,
    ip_publico,
    porta_inicial,
    porta_final,
  } of mapeamentos) {
    const regra =
      "add chain=" +
      cadeia +
      " action=src-nat src-address=" +
      ip_privado +
      " to-addresses=" +
      ip_publico;
    const portas = " to-ports=" + porta_inicial + "-" + porta_final;
    for (const protocolo of ["tcp", "udp"]) {
      linhas.push(
        regra +
          portas +
          " protocol=" +
          protocolo +
          ' comment="' +
          tag +
          " " +
          ip_privado +
          " " +
          protocolo +
          '"',
      );
    }
    if (dados.incluir_icmp)
      linhas.push(
        regra + ' protocol=icmp comment="' + tag + " " + ip_privado + ' icmp"',
      );
  }
  return linhas;
}

function iptables(geracao: GeracaoCgnat, sufixo: string) {
  const { dados, mapeamentos, plano_nome } = geracao;
  const linhas = [
    "#!/bin/sh",
    "set -eu",
    "# ERP - CGNAT determinístico - " + comentario(plano_nome),
    'CHAIN="ERP_CGNAT_' + sufixo.toUpperCase() + '"',
    'iptables -t nat -N "$CHAIN" 2>/dev/null || iptables -t nat -F "$CHAIN"',
    'iptables -t nat -A "$CHAIN" ! -o "' +
      dados.interface_saida +
      '" -j RETURN',
    'iptables -t nat -A "$CHAIN" ! -s ' + dados.rede_privada + " -j RETURN",
  ];
  for (const {
    ip_privado,
    ip_publico,
    porta_inicial,
    porta_final,
  } of mapeamentos) {
    const regra = 'iptables -t nat -A "$CHAIN" -s ' + ip_privado + "/32 -p ";
    const portas = ip_publico + ":" + porta_inicial + "-" + porta_final;
    for (const protocolo of ["tcp", "udp"])
      linhas.push(regra + protocolo + " -j SNAT --to-source " + portas);
    if (dados.incluir_icmp)
      linhas.push(regra + "icmp -j SNAT --to-source " + ip_publico);
  }
  linhas.push(
    'iptables -t nat -C POSTROUTING -j "$CHAIN" 2>/dev/null || iptables -t nat -A POSTROUTING -j "$CHAIN"',
  );
  return linhas;
}

function nftables(geracao: GeracaoCgnat, sufixo: string) {
  const { dados, mapeamentos, plano_nome } = geracao;
  const tabela = "erp_cgnat_" + sufixo;
  const linhas = [
    "#!/bin/sh",
    "set -eu",
    "# ERP - CGNAT determinístico - " + comentario(plano_nome),
    "nft -f - <<'NFT_RULESET'",
    "add table ip " + tabela,
    "delete table ip " + tabela,
    "table ip " + tabela + " {",
    "    chain postrouting {",
    "        type nat hook postrouting priority srcnat; policy accept;",
  ];
  for (const {
    ip_privado,
    ip_publico,
    porta_inicial,
    porta_final,
  } of mapeamentos) {
    const regra =
      '        oifname "' + dados.interface_saida + '" ip saddr ' + ip_privado;
    const portas = ip_publico + ":" + porta_inicial + "-" + porta_final;
    for (const protocolo of ["tcp", "udp"])
      linhas.push(regra + " meta l4proto " + protocolo + " snat to " + portas);
    if (dados.incluir_icmp)
      linhas.push(regra + " ip protocol icmp snat to " + ip_publico);
  }
  linhas.push("    }", "}", "NFT_RULESET");
  return linhas;
}

export function renderizarScriptCgnat(geracao: GeracaoCgnat) {
  // As revisões futuras devem preservar o formato das gerações existentes.
  if (geracao.formato !== 1) throw new Error("Formato CGNAT indisponível.");
  const sufixo = geracao.plano_id.replaceAll("-", "").slice(0, 16);
  const linhas =
    geracao.destino === "iptables"
      ? iptables(geracao, sufixo)
      : geracao.destino === "nftables"
        ? nftables(geracao, sufixo)
        : routerOs(geracao, sufixo);
  return linhas.join("\n") + "\n";
}
