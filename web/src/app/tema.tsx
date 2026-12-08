"use client";

import { Moon, Sun } from "lucide-react";

export function AlternarTema() {
  function alternar() {
    const tema =
      document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = tema;
    try {
      localStorage.setItem("erp-tema", tema);
    } catch {}
  }

  return (
    <button
      type="button"
      className="icon-button theme-button"
      aria-label="Alternar tema"
      title="Alternar tema"
      onClick={alternar}
    >
      <Sun className="theme-sun" size={17} aria-hidden />
      <Moon className="theme-moon" size={17} aria-hidden />
    </button>
  );
}
