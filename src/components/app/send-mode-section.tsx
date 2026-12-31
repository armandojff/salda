"use client";

import { useState } from "react";
import { Check, Send } from "lucide-react";
import { useWorkspace } from "@/components/app/workspace-provider";
import { cn } from "@/lib/utils";
import { WA_SEND_MODES, type WaSendMode } from "@/lib/whatsapp/send-mode";

/** Elige si los avisos salen solos o abriendo el WhatsApp del comercio. */
export function SendModeSection() {
  const { waSendMode, loading, refresh } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(mode: WaSendMode, label: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/whatsapp/mode", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setMsg({ ok: false, text: data.error || "No se pudo guardar la forma de envío." });
        return;
      }
      await refresh();
      setMsg({ ok: true, text: `${label} activado. Se usará en tus próximos avisos.` });
    } catch {
      setMsg({ ok: false, text: "Error de red. Inténtalo de nuevo." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-card-border bg-card p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-foreground">
          <Send className="size-[18px]" />
        </span>
        <div>
          <p className="font-display text-lg font-semibold">Forma de envío</p>
          <p className="mt-0.5 text-sm text-muted">
            Elige cómo quieres mandar tus avisos por WhatsApp. Puedes cambiarla cuando quieras.
          </p>
        </div>
      </div>

      <div role="radiogroup" aria-label="Forma de envío" className="mt-4 grid gap-3 sm:grid-cols-2">
        {WA_SEND_MODES.map((opt) => {
          const active = !loading && waSendMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={loading || busy}
              onClick={() => void save(opt.id, opt.label)}
              className={cn(
                "rounded-2xl border p-4 text-left transition-all duration-200 disabled:opacity-70",
                active
                  ? "border-accent bg-accent-soft shadow-[0_12px_32px_-26px_var(--glow)]"
                  : "border-card-border hover:border-accent/40",
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-medium">{opt.label}</span>
                <span
                  className={cn(
                    "inline-flex size-5 shrink-0 items-center justify-center rounded-full",
                    active ? "bg-accent text-accent-fg" : "border border-card-border",
                  )}
                >
                  {active ? <Check className="size-3.5" /> : null}
                </span>
              </span>
              <span className="mt-1 block text-sm text-muted">{opt.hint}</span>
            </button>
          );
        })}
      </div>

      {msg ? (
        <p role="status" className={cn("mt-3 text-sm", msg.ok ? "text-success" : "text-danger")}>
          {msg.text}
        </p>
      ) : null}
    </section>
  );
}
