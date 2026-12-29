import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import { read, utils } from "xlsx";
import { calcularCidr } from "./cidr";
import type { LotePhpIpam } from "./ipam.types";

export const LIMITE_XLS = 2 * 1024 * 1024;
export const LIMITE_HOSTS = 256 * 1024;
const LIMITE_BLOCOS = 2000;
const LIMITE_ENDERECOS = 5000;

const entidades: Record<string, string> = {
  amp: "&",
  apos: "'",
  quot: '"',
  lt: "<",
  gt: ">",
  nbsp: " ",
  ccedil: "ç",
  Ccedil: "Ç",
  atilde: "ã",
  Atilde: "Ã",
  otilde: "õ",
  Otilde: "Õ",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  acirc: "â",
  ecirc: "ê",
  ocirc: "ô",
  agrave: "à",
};

function texto(valor: unknown) {
  if (typeof valor !== "string" && typeof valor !== "number") return "";
  return String(valor)
    .replace(/&([a-zA-Z]+);/g, (original, nome: string) =>
      Object.hasOwn(entidades, nome) ? entidades[nome] : original,
    )
    .trim();
}

function chave(valor: string) {
  return valor.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function ipValido(valor: string) {
  return isIP(valor) && !valor.includes("%") ? ipaddr.parse(valor) : null;
}

function pertence(
  ip: ipaddr.IPv4 | ipaddr.IPv6,
  [rede, bits]: [ipaddr.IPv4 | ipaddr.IPv6, number],
) {
  return (
    (ip instanceof ipaddr.IPv4 &&
      rede instanceof ipaddr.IPv4 &&
      ip.match(rede, bits)) ||
    (ip instanceof ipaddr.IPv6 &&
      rede instanceof ipaddr.IPv6 &&
      ip.match(rede, bits))
  );
}

export class ErroPhpIpam extends Error {}

const colunas = [
  "endereco ip",
  "estado do ip",
  "descricao",
  "hostname",
  "mac",
  "dono",
  "dispositivo",
  "porta",
  "notas",
];

export function planejarPhpIpam(abas: unknown[][][], arquivoHosts = "") {
  const blocos: LotePhpIpam["blocos"] = [];
  const vlans = new Map<number, string>();
  const enderecos = new Map<
    string,
    Omit<LotePhpIpam["enderecos"][number], "prefixo"> & {
      blocoOriginal?: string;
    }
  >();
  const prefixosVistos = new Set<string>();
  let duplicadosConciliados = 0;

  for (const [aba, linhas] of abas.entries()) {
    let atual: string | undefined;
    let cabecalho = false;
    for (const [indice, linha] of linhas.entries()) {
      const onde = `aba ${aba + 1}, linha ${indice + 1}`;
      const campos = linha.map(texto);
      if (campos.every((campo) => !campo)) continue;
      const primeiro = campos[0] ?? "";
      const titulo = /^([^\s]+\/\d+)\s+-\s*(.*)$/.exec(primeiro);
      if (titulo) {
        const cidr = calcularCidr(titulo[1]);
        if (
          !cidr ||
          cidr.rede !== ipValido(titulo[1].split("/")[0])?.toString()
        )
          throw new ErroPhpIpam(`Prefixo inválido na ${onde}.`);
        if (prefixosVistos.has(cidr.cidr))
          throw new ErroPhpIpam(
            `Prefixo repetido na ${onde}. Confira a VRF de origem.`,
          );
        prefixosVistos.add(cidr.cidr);
        atual = cidr.cidr;
        cabecalho = false;

        const vlan = /\(vlan:\s*(\d+)\s*-\s*(.*?)\)\s*$/i.exec(titulo[2]);
        const numero = vlan ? Number(vlan[1]) : null;
        if (numero !== null && vlan) {
          const nome = vlan[2].trim() || `VLAN ${numero}`;
          const anterior = vlans.get(numero);
          if (
            numero < 1 ||
            numero > 4094 ||
            nome.length > 100 ||
            (anterior && chave(anterior) !== chave(nome))
          )
            throw new ErroPhpIpam(
              `VLAN inválida ou com nomes divergentes na ${onde}.`,
            );
          vlans.set(numero, anterior ?? nome);
        }
        const descricao = (
          vlan ? titulo[2].slice(0, vlan.index) : titulo[2]
        ).trim();
        if (descricao.length > 200)
          throw new ErroPhpIpam(
            `Descrição do bloco acima de 200 caracteres na ${onde}.`,
          );
        blocos.push({ prefixo: atual, descricao, vlan: numero });
        if (blocos.length > LIMITE_BLOCOS)
          throw new ErroPhpIpam("Envie até 2.000 blocos por lote.");
        continue;
      }
      const nomes = campos.map(chave);
      if (
        colunas.every((nome, coluna) => nomes[coluna] === nome) ||
        ((nomes[0] === "ip address" || nomes[0] === "ip") &&
          nomes[2] === "description" &&
          nomes[3] === "hostname")
      ) {
        cabecalho = true;
        continue;
      }
      if (
        /^no (?:ip )?addresses\b/i.test(primeiro) ||
        /^nenhum (?:endereco|hosts?)\b/i.test(chave(primeiro))
      )
        continue;

      const ip = ipValido(primeiro);
      if (!atual || !cabecalho || !ip || !pertence(ip, ipaddr.parseCIDR(atual)))
        throw new ErroPhpIpam(
          `Linha de endereço incompatível com o phpIPAM na ${onde}.`,
        );
      const endereco = ip.toString();

      const [
        ,
        estado = "",
        descricao = "",
        hostname = "",
        mac = "",
        responsavel = "",
        dispositivo = "",
        porta = "",
        notas = "",
      ] = campos;
      const macLimpo = mac.replace(/[:-]/g, "").toLowerCase();
      if (
        mac &&
        !/^(?:[\da-f]{12}|(?:[\da-f]{2}[:-]){5}[\da-f]{2})$/i.test(mac)
      )
        throw new ErroPhpIpam(`MAC inválido na ${onde}.`);
      if (
        descricao.length > 200 ||
        hostname.length > 253 ||
        responsavel.length > 150 ||
        notas.length > 1000 ||
        dispositivo.length > 150 ||
        porta.length > 150 ||
        estado.length > 100
      )
        throw new ErroPhpIpam(`Campo de endereço acima do limite na ${onde}.`);

      const dados: Omit<LotePhpIpam["enderecos"][number], "prefixo"> = {
        endereco,
        hostname,
        descricao,
        responsavel,
        estado:
          chave(estado) === "reserved" || chave(estado) === "reservado"
            ? "R"
            : "A",
        mac: mac ? macLimpo.match(/../g)!.join(":") : null,
        observacoes: [
          notas,
          estado && "Tag no phpIPAM: " + estado,
          dispositivo && "Dispositivo: " + dispositivo,
          porta && "Porta: " + porta,
        ]
          .filter(Boolean)
          .join("\n"),
      };
      const existente = enderecos.get(endereco);
      let blocoOriginal = atual;
      if (existente?.blocoOriginal) {
        const campos = [
          "hostname",
          "descricao",
          "responsavel",
          "estado",
          "mac",
          "observacoes",
        ] as const;
        if (campos.some((campo) => existente[campo] !== dados[campo]))
          throw new ErroPhpIpam(
            `Endereço com cadastros divergentes na ${onde}. Confira a VRF de origem.`,
          );
        duplicadosConciliados++;
        if (
          ipaddr.parseCIDR(existente.blocoOriginal)[1] >
          ipaddr.parseCIDR(atual)[1]
        )
          blocoOriginal = existente.blocoOriginal;
      }
      enderecos.set(endereco, { ...dados, blocoOriginal });
      if (enderecos.size > LIMITE_ENDERECOS)
        throw new ErroPhpIpam("Envie até 5.000 endereços por lote.");
    }
  }
  if (blocos.length === 0)
    throw new ErroPhpIpam(
      "A planilha precisa conter os blocos CIDR do phpIPAM.",
    );
  const nomesHosts = new Map<string, Set<string>>();
  for (const [indice, linha] of arquivoHosts.split(/\r?\n/).entries()) {
    const campos = linha.trim().split("#")[0].trim().split(/\s+/);
    if (!campos[0]) continue;
    const ip = ipValido(campos[0]);
    if (
      !ip ||
      campos.length < 2 ||
      campos.slice(1).some((nome) => !/^[a-z\d_.-]{1,253}$/i.test(nome))
    )
      throw new ErroPhpIpam(`Registro inválido no TXT, linha ${indice + 1}.`);
    const endereco = ip.toString();
    const nomes = nomesHosts.get(endereco) ?? new Set<string>();
    for (const nome of campos.slice(1)) nomes.add(nome.toLowerCase());
    nomesHosts.set(endereco, nomes);
  }

  let hostsConciliados = 0;
  const foraDosBlocos: string[] = [];
  const origens = blocos
    .map(({ prefixo }) => ({
      prefixo,
      rede: ipaddr.parseCIDR(prefixo),
      cidr: calcularCidr(prefixo)!,
    }))
    .sort((a, b) => b.rede[1] - a.rede[1]);
  const maisEspecifico = (endereco: string) => {
    const ip = ipaddr.parse(endereco);
    return origens.find((item) => pertence(ip, item.rede));
  };

  for (const [endereco, nomes] of nomesHosts) {
    const existente = enderecos.get(endereco);
    if (!existente && !maisEspecifico(endereco)) {
      foraDosBlocos.push(endereco);
      continue;
    }
    const [principal, ...apelidos] = nomes;
    if (existente) {
      hostsConciliados++;
      if (!existente.hostname) existente.hostname = principal;
      apelidos.push(principal);
    }
    const item = existente ?? {
      endereco,
      hostname: principal,
      descricao: "",
      estado: "A" as const,
      mac: null,
      responsavel: "",
      observacoes: "",
    };
    const extras = apelidos.filter(
      (nome) => nome !== item.hostname.toLowerCase(),
    );
    if (extras.length)
      item.observacoes = [
        item.observacoes,
        "Nomes no TXT: " + extras.join(", "),
      ]
        .filter(Boolean)
        .join("\n");
    if (item.observacoes.length > 2048)
      throw new ErroPhpIpam(
        "As observações ou aliases de um endereço excedem 2.048 caracteres.",
      );
    enderecos.set(endereco, item);
  }
  if (enderecos.size > LIMITE_ENDERECOS)
    throw new ErroPhpIpam("Envie até 5.000 endereços por lote.");

  let realocados = 0;
  const lote: LotePhpIpam = {
    blocos,
    vlans: Array.from(vlans, ([numero, nome]) => ({ numero, nome })),
    enderecos: Array.from(enderecos.values(), ({ blocoOriginal, ...item }) => {
      const rede = maisEspecifico(item.endereco)!;
      if (
        rede.cidr.broadcast &&
        [rede.cidr.rede, rede.cidr.broadcast].includes(item.endereco)
      )
        throw new ErroPhpIpam(
          "Um endereço coincide com a rede ou o broadcast do bloco mais específico.",
        );
      if (blocoOriginal && blocoOriginal !== rede.prefixo) realocados++;
      return { ...item, prefixo: rede.prefixo };
    }),
  };
  return {
    lote,
    hostsConciliados,
    foraDosBlocos,
    realocados,
    duplicadosConciliados,
  };
}

export function lerPhpIpam(xls: ArrayBuffer, hosts: string) {
  const assinatura = new Uint8Array(xls, 0, Math.min(xls.byteLength, 8));
  if (
    assinatura.length !== 8 ||
    ![208, 207, 17, 224, 161, 177, 26, 225].every(
      (byte, indice) => assinatura[indice] === byte,
    )
  )
    throw new ErroPhpIpam("Selecione um arquivo .xls exportado pelo phpIPAM.");
  let abas: unknown[][][];
  try {
    const excel = read(xls, {
      type: "array",
      cellFormula: false,
      cellHTML: false,
    });
    if (excel.SheetNames.length > 64) throw new Error();
    abas = excel.SheetNames.map((nome) => {
      const aba = excel.Sheets[nome];
      if (!aba["!ref"]) return [];
      const { e, s } = utils.decode_range(aba["!ref"]);
      if (e.r - s.r > 16000 || e.c - s.c > 32) throw new Error();
      return utils.sheet_to_json<unknown[]>(aba, {
        header: 1,
        defval: "",
        raw: true,
        blankrows: true,
      });
    });
  } catch {
    throw new ErroPhpIpam(
      "Não foi possível ler a planilha XLS ou ela excede os limites.",
    );
  }
  return planejarPhpIpam(abas, hosts);
}
