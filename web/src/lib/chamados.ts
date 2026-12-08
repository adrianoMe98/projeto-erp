import type { StatusChamado, TipoEquipamento } from "./database.types";

export const statusChamado: Record<StatusChamado, string> = {
  A: "Aberto",
  E: "Em andamento",
  G: "Aguardando cliente",
  C: "Concluído",
  X: "Cancelado",
};

export const tiposEquipamento: Record<TipoEquipamento, string> = {
  R: "Roteador/Borda",
  S: "Switch/Core",
  O: "OLT",
  V: "Servidor/Virtualização",
};

export function isStatusChamado(value: unknown): value is StatusChamado {
  return typeof value === "string" && Object.hasOwn(statusChamado, value);
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
  );
}

export function parseChamado(form: FormData) {
  const titulo = String(form.get("titulo") ?? "").trim();
  const descricao = String(form.get("descricao") ?? "").trim();
  const length = Array.from(titulo).length;
  if (length < 5 || length > 200)
    throw new Error("Informe um título entre 5 e 200 caracteres.");
  if (Array.from(descricao).length < 10)
    throw new Error("Descreva o chamado com pelo menos 10 caracteres.");
  return { titulo, descricao };
}

export function parseApontamento(form: FormData) {
  const descricao_atividade = String(
    form.get("descricao_atividade") ?? "",
  ).trim();
  const horas = String(form.get("tempo_gasto") ?? "")
    .trim()
    .replace(",", ".");
  if (!descricao_atividade) throw new Error("Descreva a atividade realizada.");
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(horas) || Number(horas) < 0.01)
    throw new Error(
      "Informe o tempo em horas, de 0,01 a 99.999,99, com até duas casas decimais.",
    );
  return { descricao_atividade, tempo_gasto: Number(horas) };
}

export function formatoCronometro(segundos: number) {
  return [
    Math.floor(segundos / 3600),
    Math.floor((segundos % 3600) / 60),
    segundos % 60,
  ]
    .map((parte) => String(parte).padStart(2, "0"))
    .join(":");
}

export function formatoHoras(horas: number) {
  return horas.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " h";
}

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Recife",
});

export function formatoDataHora(valor: string) {
  return dataHora.format(new Date(valor));
}
