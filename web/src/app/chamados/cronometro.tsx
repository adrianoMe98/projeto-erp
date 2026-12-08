"use client";

import { useEffect, useState } from "react";
import { formatoCronometro } from "@/lib/chamados";
import type { StatusChamado } from "@/lib/database.types";

export function Cronometro({
  tempoInicial,
  rodando,
  status,
}: {
  tempoInicial: number;
  rodando: boolean;
  status: StatusChamado;
}) {
  const segundosIniciais = Math.floor(tempoInicial / 1000);
  const [total, setTotal] = useState(segundosIniciais);
  useEffect(() => {
    if (!rodando) return;
    const marco = performance.now();
    const atualizar = () =>
      setTotal(Math.floor((tempoInicial + performance.now() - marco) / 1000));
    atualizar();
    const intervalo = setInterval(atualizar, 250);
    return () => clearInterval(intervalo);
  }, [rodando, tempoInicial]);
  return (
    <p className="helpdesk-cronometro">
      <span>Cronômetro</span>
      <strong>{formatoCronometro(rodando ? total : segundosIniciais)}</strong>
      <span>{rodando ? "Rodando" : status === "G" ? "Pausado" : "Parado"}</span>
    </p>
  );
}
