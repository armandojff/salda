"use client";

import { Clock } from "lucide-react";
import { useWorkspace } from "@/components/app/workspace-provider";
import { cn } from "@/lib/utils";

const SOON_DAYS = 5;

/** Días que quedan del mes gratis (siempre) o de la membresía (solo si está por vencer). */
export function MembershipBanner() {
  const { loading, authenticated, onTrial, daysLeft, activateUrl } = useWorkspace();
  if (loading || !authenticated) return null;
  const soon = daysLeft <= SOON_DAYS;
  if (!onTrial && !soon) return null;

  const days = `${daysLeft} día${daysLeft === 1 ? "" : "s"}`;
  const text = onTrial
    ? daysLeft <= 1
      ? "Hoy es el último día de tu mes gratis."
      : `Mes gratis: te quedan ${days}.`
    : daysLeft <= 1
      ? "Tu plan vence hoy."
      : `Tu plan vence en ${days}.`;

  return (
    <div
      className={cn(
        "mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border px-4 py-2 text-sm sm:mb-5 sm:py-2.5",
        soon
          ? "border-warning/40 bg-warning/10"
          : "border-card-border bg-card",
      )}
    >
      <Clock className={cn("h-4 w-4 shrink-0", soon ? "text-warning" : "text-muted")} />
      <p className="min-w-0 flex-1">
        <span className="font-semibold">{text}</span>{" "}
        <span className={cn("text-muted", !soon && "max-sm:hidden")}>
          {onTrial
            ? "Cuando quieras, activa tu plan y sigues sin perder nada."
            : "Renueva para que tus avisos no se detengan."}
        </span>
      </p>
      {activateUrl ? (
        <a
          href={activateUrl}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-fg transition hover:opacity-90"
        >
          {onTrial ? "Activar plan" : "Renovar"}
        </a>
      ) : null}
    </div>
  );
}
