"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import type { RenewalsDashboard } from "@/lib/renewals";
import { cn } from "@/lib/utils";

export function FirstSteps({
  guide,
  onDismiss,
}: {
  guide: NonNullable<RenewalsDashboard["guide"]>;
  onDismiss: () => void;
}) {
  const next = guide.steps.find((step) => !step.done);
  const done = guide.steps.filter((step) => step.done).length;

  return (
    <section className="rounded-2xl border border-card-border bg-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Primeros pasos</h2>
          <p className="mt-0.5 text-sm text-muted">
            {done} de {guide.steps.length} listos. Sigue el orden para empezar a cobrar.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="-m-2 shrink-0 p-2 text-xs font-semibold text-muted hover:text-foreground"
        >
          Ocultar
        </button>
      </div>
      <ol className="mt-4 space-y-2">
        {guide.steps.map((step, index) => (
          <li key={step.id}>
            <Link
              href={step.href}
              className={cn(
                "flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition",
                step.done
                  ? "border-transparent bg-accent-soft text-muted"
                  : step.id === next?.id
                    ? "border-accent bg-accent-soft"
                    : "border-card-border",
              )}
            >
              <span
                className={cn(
                  "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold",
                  step.done ? "bg-success/15 text-success" : "bg-background",
                )}
              >
                {step.done ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              <span className={cn("min-w-0 flex-1 font-medium", step.done && "line-through")}>
                {step.label}
              </span>
              {!step.done ? <span className="text-xs font-semibold">Ir</span> : null}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
