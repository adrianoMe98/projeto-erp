"use client";

import { useEffect, useState } from "react";
import { formatoCronometro } from "@/lib/chamados";
import type { StatusChamado } from "@/lib/database.types";

export function Cronometro({
  acumulado,
  inicio,
  status,
}: {
  acumulado: number;
  inicio: string | null;
  status: StatusChamado;
}) {
  const [total, setTotal] = useState(acumulado);
  useEffect(() => {
    if (!inicio) return;
    const comeco = Date.parse(inicio);
    const atualizar = () =>
      setTotal(
        acumulado + Math.max(0, Math.floor((Date.now() - comeco) / 1000)),
      );
    atualizar();
    const intervalo = setInterval(atualizar, 1000);
    return () => clearInterval(intervalo);
  }, [acumulado, inicio]);
  return (
    <p className="helpdesk-cronometro">
      <span>Cronômetro</span>
      <strong>{formatoCronometro(inicio ? total : acumulado)}</strong>
      <span>{inicio ? "Rodando" : status === "G" ? "Pausado" : "Parado"}</span>
    </p>
  );
}
