"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

export function DialogIpam({
  titulo,
  fechar,
  classe,
  children,
}: {
  titulo: React.ReactNode;
  fechar: () => void;
  classe?: string;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const rotulo = useId();
  useEffect(() => {
    const atual = dialog.current;
    atual?.showModal();
    return () => atual?.close();
  }, []);

  function dispensar() {
    dialog.current?.close();
    fechar();
  }

  return (
    <dialog
      className={"erp-dialog " + (classe ?? "")}
      ref={dialog}
      aria-labelledby={rotulo}
      onCancel={(event) => {
        event.preventDefault();
        dispensar();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const { top, right, bottom, left } =
          event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < left ||
          event.clientX > right ||
          event.clientY < top ||
          event.clientY > bottom
        )
          dispensar();
      }}
    >
      <div className="dialog-titulo">
        <h2 id={rotulo}>{titulo}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Fechar"
          onClick={dispensar}
        >
          <X size={20} aria-hidden />
        </button>
      </div>
      {children}
    </dialog>
  );
}
