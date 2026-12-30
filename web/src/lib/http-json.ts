export async function lerCorpoJson(request: Request, limite: number) {
  const leitor = request.body?.getReader();
  if (!leitor) return { status: 400 as const };
  const texto = new TextDecoder("utf-8", { fatal: true });
  let conteudo = "";
  let bytes = 0;
  try {
    for (;;) {
      const parte = await leitor.read();
      if (parte.done) break;
      bytes += parte.value.byteLength;
      if (bytes > limite) {
        await leitor.cancel();
        return { status: 413 as const };
      }
      conteudo += texto.decode(parte.value, { stream: true });
    }
    return {
      status: 200 as const,
      dados: JSON.parse(conteudo + texto.decode()) as unknown,
    };
  } catch {
    return { status: 400 as const };
  } finally {
    leitor.releaseLock();
  }
}
