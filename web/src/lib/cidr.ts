import ipaddr from "ipaddr.js";

function endereco(valor: bigint, bytes: number) {
  return ipaddr
    .fromByteArray(
      Array.from({ length: bytes }, (_, posicao) =>
        Number((valor >> BigInt((bytes - posicao - 1) * 8)) & 255n),
      ),
    )
    .toString();
}

export function calcularCidr(entrada: string) {
  const texto = entrada.trim();
  if (!ipaddr.isValidCIDR(texto)) return null;
  const [ip, prefixo] = ipaddr.parseCIDR(texto);
  const ipv4 = ip.kind() === "ipv4";
  if (
    texto.includes("%") ||
    (ipv4 && !ipaddr.IPv4.isValidFourPartDecimal(texto.split("/")[0]))
  )
    return null;
  const bytes = ipv4 ? 4 : 16;
  const todos = (1n << BigInt(bytes * 8)) - 1n;
  const tamanho = 1n << BigInt(bytes * 8 - prefixo);
  const mascara = todos ^ (tamanho - 1n);
  const valor = ip
    .toByteArray()
    .reduce((num, byte) => (num << 8n) + BigInt(byte), 0n);
  const rede = valor & mascara;
  const ultimo = rede + tamanho - 1n;
  const reservados = ipv4 && prefixo <= 30 ? 1n : 0n;
  return {
    familia: ipv4 ? 4 : 6,
    prefixo,
    cidr: endereco(rede, bytes) + "/" + prefixo,
    rede: endereco(rede, bytes),
    mascara: endereco(mascara, bytes),
    primeiroHost: endereco(rede + reservados, bytes),
    ultimoHost: endereco(ultimo - reservados, bytes),
    broadcast: ipv4 && prefixo <= 30 ? endereco(ultimo, bytes) : null,
    utilizaveis: tamanho - reservados * 2n,
    fatias: ipv4 && prefixo < 24 ? 2 ** (24 - prefixo) : 0,
  };
}
