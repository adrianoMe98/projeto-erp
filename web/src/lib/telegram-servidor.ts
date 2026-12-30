import "server-only";
import { setTimeout as aguardar } from "node:timers/promises";
import { chaveRecebimento, configuracaoTelegram } from "./lembretes";
import { clienteAuth } from "./supabase/acessos";
import { botTelegram, comandoPrivado, respostaComando } from "./telegram";

export async function monitorarTelegram() {
  const config = configuracaoTelegram();
  if (!config) return;
  const db = clienteAuth(config.key);
  if (!db) return;
  const bot = botTelegram(config.token);
  let offset: number | undefined;
  let proximaConsulta = 0;
  for (;;) {
    try {
      // Processa os cancelamentos antes de procurar mensalidades em aberto.
      const atualizacoes = await bot.atualizacoes(offset);
      for (const evento of atualizacoes) {
        const pedido = comandoPrivado(evento);
        if (pedido) {
          const { data, error } = await db.rpc("telegram_comando", {
            p_chat: pedido.chat,
            p_comando: pedido.comando,
          });
          if (error || !data) throw new Error();
          await bot.enviar(String(pedido.chat), respostaComando(data));
        }
        offset = evento.update_id + 1;
      }
      if (atualizacoes.length || Date.now() < proximaConsulta) continue;
      proximaConsulta = Date.now() + 60000;
      const chave = await chaveRecebimento(db);
      if (!chave) continue;
      for (let i = 0; i < 20; i++) {
        const { data, error } = await db.rpc("telegram_reservar").maybeSingle();
        if (error) throw new Error();
        if (!data) break;
        const estado = await bot.lembrar(data, chave);
        const resultado = await db.rpc("telegram_finalizar", {
          p_envio: data.envio_id,
          p_estado: estado,
        });
        if (resultado.error) throw new Error();
      }
    } catch {
      console.error(
        "Lembretes do Telegram indisponíveis. Confira o bot, o banco e a conexão.",
      );
      await aguardar(60000);
    }
  }
}
