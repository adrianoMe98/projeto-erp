"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export function AlternarTema() {
  const [claro, setClaro] = useState(false);
  useEffect(() => {
    setClaro(document.documentElement.dataset.theme === "light");
  }, []);

  function alternar() {
    const proximoClaro = document.documentElement.dataset.theme !== "light";
    document.documentElement.dataset.theme = proximoClaro ? "light" : "dark";
    setClaro(proximoClaro);
    try {
      localStorage.setItem("erp-tema", proximoClaro ? "light" : "dark");
    } catch {}
  }

  return (
    <button
      type="button"
      className="icon-button theme-button"
      aria-label="Alternar tema"
      aria-pressed={claro}
      title={claro ? "Ativar tema escuro" : "Ativar tema claro"}
      onClick={alternar}
    >
      <Sun className="theme-sun" size={17} aria-hidden />
      <Moon className="theme-moon" size={17} aria-hidden />
    </button>
  );
}
