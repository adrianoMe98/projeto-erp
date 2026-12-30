export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.ERP_TELEGRAM_ATIVO === "1"
  ) {
    const { monitorarTelegram } = await import("./lib/telegram-servidor");
    void monitorarTelegram();
  }
}
