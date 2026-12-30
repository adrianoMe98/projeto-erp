import { describe, expect, it } from "vitest";
import { calcularCidr } from "./cidr";

describe("calculadora CIDR", () => {
  it("normaliza a rede IPv4 e calcula os hosts e as fatias", () => {
    expect(calcularCidr("10.20.1.2/22")).toMatchObject({
      cidr: "10.20.0.0/22",
      primeiroHost: "10.20.0.1",
      ultimoHost: "10.20.3.254",
      broadcast: "10.20.3.255",
      mascara: "255.255.252.0",
      utilizaveis: 1022n,
      fatias: 4,
    });
  });

  it("permite ambos os endereços de um enlace IPv4 /31", () => {
    expect(calcularCidr("192.0.2.3/31")).toMatchObject({
      primeiroHost: "192.0.2.2",
      ultimoHost: "192.0.2.3",
      broadcast: null,
      utilizaveis: 2n,
    });
  });

  it("conserva a precisão de 128 bits no IPv6", () => {
    expect(calcularCidr("2001:db8::7/32")).toMatchObject({
      cidr: "2001:db8::/32",
      primeiroHost: "2001:db8::",
      ultimoHost: "2001:db8:ffff:ffff:ffff:ffff:ffff:ffff",
      broadcast: null,
      utilizaveis: 1n << 96n,
      fatias: 0,
    });
  });

  it("rejeita formatos não suportados pelo formulário", () => {
    for (const valor of [
      "1.2.3/24",
      "0x0A.2.3.4/24",
      "fe80::1%eth0/64",
      "10.0.0.0/33",
    ]) {
      expect(calcularCidr(valor)).toBeNull();
    }
  });
});
