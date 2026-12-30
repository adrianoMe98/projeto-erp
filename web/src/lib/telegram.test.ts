import { describe, expect, it, vi } from "vitest";
import { botTelegram, comandoPrivado, respostaComando } from "./telegram";
import { chaveParaLembrete, linkLembrete, mensagemCobranca } from "./cobrancas";

const envio = {
  chat_id: "23456",
  envio_id: "id",
  etapa: 0,
  referencia: "02/2032",
  nome_fantasia: "Empresa & Filhos",
  valor: 125.5,
  data_vencimento: "2032-02-29",
} as const;

describe("lembretes Pix", () => {
  it("aceita chaves de divulgação e não usa CPF como chave", () => {
    expect(chaveParaLembrete("  Suporte+pix@example.test ")).toBe(
      "suporte+pix@example.test",
    );
    expect(chaveParaLembrete("+55 (85) 98888-1111")).toBe("+5585988881111");
    const aleatoria = "aaaaaaaa-1111-2222-bbbb-111122223333";
    expect(chaveParaLembrete(aleatoria)).toBe(aleatoria);
    for (const valor of [
      "",
      "11122233344",
      "111.222.333-44",
      "abc\nsite@example.test",
      "http://example.test",
    ])
      expect(chaveParaLembrete(valor)).toBeNull();
  });
  it("gera rascunhos com a chave em uma linha e preserva centavos e caracteres especiais", () => {
    const chave = "pix+empresa@example.test";
    const texto = mensagemCobranca({ ...envio, estado: "vence_hoje" }, chave);
    for (const canal of ["whatsapp", "telegram"] as const) {
      const url = new URL(linkLembrete(canal, "+5585999999999", texto)!);
      expect(url.origin + url.pathname).toBe(
        canal === "telegram"
          ? "https://t.me/+5585999999999"
          : "https://wa.me/5585999999999",
      );
      expect(url.searchParams.get("text")).toBe(texto);
    }
    expect(texto).toContain("\n" + chave + "\n");
    expect(texto).toMatch(/R\$\s125,50/);
    expect(linkLembrete("telegram", "https://example.test", texto)).toBeNull();
  });
  it("só vincula e cancela em conversa privada do próprio usuário", () => {
    const chat = { id: 456, type: "private" };
    const message = { chat, from: { id: 456, is_bot: false }, text: "/start" };
    const evento = { update_id: 12, message };
    expect(comandoPrivado(evento)).toEqual({ chat: 456, comando: "start" });
    expect(
      comandoPrivado({ ...evento, message: { ...message, text: "/stop" } })
        ?.comando,
    ).toBe("stop");
    for (const alteracao of [
      { chat: { ...chat, type: "group" } },
      { from: { id: 123, is_bot: false } },
      { from: { id: 456, is_bot: true } },
      { text: "/start link" },
    ])
      expect(
        comandoPrivado({ ...evento, message: { ...message, ...alteracao } }),
      ).toBeNull();
    expect(respostaComando("cancelado")).toMatch(/cancelados/);
  });
  it("consulta atualizações e envia texto simples pelo bot com confirmação de aceite", async () => {
    const http = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ ok: true, result: [] }))
      .mockResolvedValueOnce(
        Response.json({
          ok: true,
          result: { message_id: 9, chat: { id: 23456 } },
        }),
      );
    const bot = botTelegram("123:teste", http);
    expect(await bot.atualizacoes(100)).toEqual([]);
    expect(JSON.parse(String(http.mock.calls[0][1]?.body)).offset).toBe(100);
    expect(await bot.lembrar(envio, "pix@example.test")).toBe("aceito");
    const [url, opcoes] = http.mock.calls[1];
    expect(url).toBe("https://api.telegram.org/bot123:teste/sendMessage");
    const corpo = JSON.parse(String(opcoes?.body));
    expect(corpo.chat_id).toBe("23456");
    expect(corpo.text).toMatch(
      /vence hoje.*R\$\s125,50.*pix@example.test.*\/stop/s,
    );
    expect(corpo.parse_mode).toBeUndefined();
  });
  it("não repete uma mensagem em caso de falha ou resposta incerta", async () => {
    const http = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ ok: false }, { status: 403 }))
      .mockRejectedValueOnce(new Error("falha de rede"))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    const bot = botTelegram("123:teste", http);
    for (const estado of ["recusado", "incerto", "incerto"])
      expect(await bot.lembrar(envio, "pix@example.test")).toBe(estado);
    expect(http).toHaveBeenCalledTimes(3);
  });
});
