"use client";

import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { revealInModal } from "@/lib/viewport";

/** Varios modales pueden encadenarse: el fondo se libera cuando se cierra el último. */
let openModals = 0;
let prevOverflow = "";

function lockScroll() {
  if (openModals++ === 0) {
    prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  return () => {
    if (--openModals === 0) document.body.style.overflow = prevOverflow;
  };
}

/**
 * Modal centrado: siempre queda dentro de la zona visible de la pantalla.
 * Con el teclado abierto, iPhone desplaza esa zona, así que el modal la sigue.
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
  useEffect(() => {
    if (!open) return;
    return lockScroll();
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  // Se pinta en <body> para que quede centrado en la pantalla (y no dentro de la página,
  // que tiene animaciones y se desplaza).
  // No se cierra al clic fuera ni con Escape: solo con el icono X o el botón Cerrar.
  return createPortal(
    <div className="fixed inset-0 z-[80]">
      <div aria-hidden className="absolute inset-0 touch-none bg-transparent backdrop-blur-md" />
      <div
        className="absolute inset-x-0 flex items-end justify-center p-3 sm:items-center sm:p-4"
        style={{
          top: "var(--vvtop, 0px)",
          height: "var(--vvh, 100%)",
          paddingTop: "max(0.75rem, env(safe-area-inset-top))",
          paddingBottom: "var(--modal-pb, max(0.75rem, env(safe-area-inset-bottom)))",
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          data-modal
          className={cn(
            "relative z-10 max-h-full w-full max-w-md overflow-y-auto overscroll-contain rounded-[1.5rem] border border-card-border bg-card p-5 shadow-[0_24px_60px_-36px_rgba(20,33,61,0.45)] animate-pop sm:p-6",
            className,
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 break-words">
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
      </div>
    </div>,
    document.body,
  );
}

/** Botones del modal: quedan fijos abajo aunque el contenido sea largo. */
export function ModalActions({ children }: { children: ReactNode }) {
  return (
    <div
      data-modal-actions
      className="sticky -bottom-5 z-10 -mx-1 -mb-5 flex gap-2 bg-card px-1 pb-4 pt-3 sm:-bottom-6 sm:-mb-6 sm:pb-5 [&>*]:min-w-0 [&>*]:px-2"
    >
      {children}
    </div>
  );
}

function revealError(el: HTMLParagraphElement | null) {
  if (el) revealInModal(el);
}

/** Error de un formulario en modal: se trae a la vista al aparecer. */
export function ModalError({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      role="alert"
      ref={revealError}
      className={cn("text-sm text-danger", className)}
    >
      {children}
    </p>
  );
}
