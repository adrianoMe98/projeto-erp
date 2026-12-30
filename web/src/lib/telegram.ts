import { mensagemCobranca } from "./cobrancas";
import type { EnvioTelegram, ResultadoTelegram } from "./financeiro.types";

type Atualizacao = {
  update_id: number;
  message?: {
    chat: { type: string; id: number };
    from?: { id: number; is_bot: boolean };
    text?: string;
  };
};

export function comandoPrivado({ message }: Atualizacao) {
  if (
    !message?.from ||
    message.from.is_bot ||
    message.chat.type !== "private" ||
    !Number.isSafeInteger(message.chat.id) ||
    message.chat.id < 1 ||
    message.from.id !== message.chat.id
  )
    return null;
  const texto = message.text?.trim().toLowerCase();
  if (texto === "/start")
    return { chat: message.chat.id, comando: "start" as const };
  if (texto === "/stop" || texto === "/parar")
    return { chat: message.chat.id, comando: "stop" as const };
  return null;
}

export function respostaComando(resultado: string) {
  if (resultado === "cancelado")
    return "Lembretes automáticos cancelados. Para voltar, use /start.";
  if (resultado === "vinculado")
    return "Lembretes automáticos ativos. Para cancelar, use /stop.";
  return [
    "Para autorizar até três lembretes por mensalidade, envie este código somente ao seu consultor pelo canal que vocês já utilizam.",
    resultado,
    "O código vale por 30 minutos. Use /stop para cancelar a autorização.",
  ].join("\n");
}

type Resultado = Exclude<ResultadoTelegram, "reservado">;

export function botTelegram(token: string, requisicao = fetch) {
  async function solicitar(
    metodo: "getUpdates" | "sendMessage",
    dados: object,
  ) {
    const resposta = await requisicao(
      "https://api.telegram.org/bot" + token + "/" + metodo,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dados),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(metodo === "getUpdates" ? 35000 : 10000),
      },
    );
    return await resposta.json();
  }

  async function enviar(chat: string, texto: string): Promise<Resultado> {
    try {
      const resposta = await solicitar("sendMessage", {
        chat_id: chat,
        text: texto,
        link_preview_options: { is_disabled: true },
      });
      if (resposta?.ok === false) return "recusado";
      if (
        resposta?.ok === true &&
        Number.isSafeInteger(resposta.result?.message_id) &&
        String(resposta.result?.chat?.id) === chat
      )
        return "aceito";
    } catch {
      // O erro de rede pode incluir a URL com o token. A entrega ficou incerta.
    }
    return "incerto";
  }

  return {
    enviar,
    async atualizacoes(offset?: number): Promise<Atualizacao[]> {
      const resposta = await solicitar("getUpdates", {
        offset,
        timeout: 25,
        allowed_updates: ["message"],
      });
      if (resposta?.ok !== true || !Array.isArray(resposta.result))
        throw new Error("Não foi possível consultar o bot.");
      return resposta.result;
    },
    async lembrar(item: EnvioTelegram, chave: string) {
      const estado =
        item.etapa === 0
          ? "vence_hoje"
          : item.etapa < 0
            ? "a_vencer"
            : "atrasado";
      const texto = mensagemCobranca({ ...item, estado }, chave);
      return enviar(
        item.chat_id,
        texto + "\nPara cancelar os lembretes, use /stop.",
      );
    },
  };
}
