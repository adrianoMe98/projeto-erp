"use client";

import { PanelLeft, Search, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

export function RecolherMenu() {
  return (
    <button
      type="button"
      className="icon-button sidebar-toggle"
      aria-label="Recolher ou expandir menu"
      aria-controls="menu-workspace"
      title="Recolher ou expandir menu"
      onClick={(event) => {
        const mini = document.documentElement.dataset.sidebar !== "mini";
        document.documentElement.dataset.sidebar = mini ? "mini" : "full";
        event.currentTarget.setAttribute("aria-pressed", String(mini));
        try {
          localStorage.setItem("erp-sidebar", mini ? "mini" : "full");
        } catch {}
      }}
      ref={(botao) => {
        botao?.setAttribute(
          "aria-pressed",
          String(document.documentElement.dataset.sidebar === "mini"),
        );
      }}
    >
      <PanelLeft size={18} aria-hidden />
    </button>
  );
}

export function BuscaGlobal() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    function atalho(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        if (document.querySelector("dialog[open]")) return;
        event.preventDefault();
        dialog.current?.showModal();
      }
    }
    document.addEventListener("keydown", atalho);
    return () => document.removeEventListener("keydown", atalho);
  }, []);
  return (
    <>
      <button
        type="button"
        className="global-search secondary"
        aria-label="Buscar IP ou bloco"
        onClick={() => dialog.current?.showModal()}
      >
        <Search size={16} aria-hidden />
        <span>Buscar IP ou bloco...</span>
        <kbd>Ctrl+K</kbd>
      </button>
      <dialog
        className="erp-dialog search-dialog"
        ref={dialog}
        aria-labelledby="busca-global"
      >
        <div className="dialog-titulo">
          <h2 id="busca-global">Buscar IP ou bloco</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Fechar busca"
            onClick={() => dialog.current?.close()}
          >
            <X size={19} aria-hidden />
          </button>
        </div>
        <form
          className="flex gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const q = String(
              new FormData(event.currentTarget).get("q") ?? "",
            ).trim();
            dialog.current?.close();
            router.push("/ipam?" + new URLSearchParams({ q }));
          }}
        >
          <input
            name="q"
            aria-label="Buscar por prefixo, IP ou nome"
            type="search"
            maxLength={100}
            placeholder="Prefixo, IP ou nome"
            required
          />
          <button>Buscar</button>
        </form>
      </dialog>
    </>
  );
}
