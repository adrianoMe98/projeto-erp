import type { DestinoCgnat } from "./cgnat.types";

export const destinosCgnat = {
  routeros6: "MikroTik RouterOS 6",
  routeros7: "MikroTik RouterOS 7",
  iptables: "Linux iptables",
  nftables: "Linux nftables",
} satisfies Record<DestinoCgnat, string>;

export function isDestinoCgnat(valor: unknown): valor is DestinoCgnat {
  return typeof valor === "string" && Object.hasOwn(destinosCgnat, valor);
}
