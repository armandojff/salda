"use client";

import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

/**
 * Modal centrado: siempre queda dentro de la pantalla (si el contenido es largo,
 * se desplaza dentro del propio modal, sin que la página tenga que subir o bajar).
 */
export function Modal({
  open,
  title,
  description,
  children,
  onClose,
  className,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  onClose: () => void;
  className?: string;
}) {
  // Bloquea el scroll del fondo mientras el modal está abierto.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  // Se pinta en <body> para que quede centrado en la pantalla (y no dentro de la página,
  // que tiene animaciones y se desplaza).
  // No se cierra al clic fuera ni con Escape: solo con el icono X o el botón Cerrar.
  return createPortal(
    <div
      className="fixed inset-x-0 top-0 z-[80] flex items-end justify-center p-3 sm:items-center sm:p-4"
      style={{
        height: "var(--vvh, 100dvh)",
        paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))",
      }}
    >
      <div
        aria-hidden
        className="absolute inset-0 bg-transparent backdrop-blur-md"
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          "relative z-10 max-h-[calc(var(--vvh,100dvh)-1.5rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-[1.5rem] border border-card-border bg-card p-5 shadow-[0_24px_60px_-36px_rgba(20,33,61,0.45)] animate-pop sm:max-h-[calc(var(--vvh,100dvh)-2rem)] sm:p-6",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-tight">{title}</h2>
            {description ? (
              <div className="mt-1.5 text-sm leading-relaxed text-muted">{description}</div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-card-border text-muted transition hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** Botones del modal: quedan fijos abajo aunque el contenido sea largo. */
export function ModalActions({ children }: { children: ReactNode }) {
  return (
    <div className="sticky -bottom-5 z-10 -mb-1 flex gap-2 bg-card/95 pb-1 pt-3 backdrop-blur sm:-bottom-6">
      {children}
    </div>
  );
}
