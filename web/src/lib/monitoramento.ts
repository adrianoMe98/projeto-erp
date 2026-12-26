import { isUuid } from "./chamados";

function registro(valor: unknown): Record<string, unknown> {
  return valor && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : {};
}

export function lerAlertas(dados: unknown, equipamentos: Set<string>) {
  const grupo = registro(dados);
  if (
    grupo.version !== "4" ||
    !Array.isArray(grupo.alerts) ||
    grupo.alerts.length > 50
  )
    return null;
  return grupo.alerts.flatMap((valor) => {
    const aviso = registro(valor);
    const labels = registro(aviso.labels);
    const { erp_equipamento_id: id, alertname: nome } = labels;
    const { startsAt: inicio, fingerprint } = aviso;
    if (
      aviso.status !== "firing" ||
      !isUuid(id) ||
      !equipamentos.has(id.toLowerCase()) ||
      typeof nome !== "string" ||
      !/^[A-Za-z0-9_.:-]{1,80}$/.test(nome) ||
      typeof inicio !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(
        inicio,
      ) ||
      !Number.isFinite(Date.parse(inicio)) ||
      typeof fingerprint !== "string" ||
      !/^[0-9a-f]{16}$/.test(fingerprint)
    )
      return [];
    return [
      {
        p_equipamento: id,
        p_fingerprint: fingerprint,
        p_inicio: inicio,
        p_alerta: nome,
      },
    ];
  });
}
