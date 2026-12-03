"use client";

import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { useWorkspace } from "@/components/app/workspace-provider";
import { Modal } from "@/components/ui/modal";
import { statusClass, statusLabel, type DebtorStatus } from "@/lib/demo-data";
import { cn } from "@/lib/utils";

export type SendMember = {
  id: string;
  name: string;
  phone: string;
  dueDate: string;
  status: DebtorStatus;
};

type SendResponse = {
  ok: boolean;
  mode?: "automatic" | "manual";
  waMeUrl?: string;
  error?: string;
};

/**
 * Ventana de envío de credenciales vigentes.
 * - "Enviar a todos" o "Enviar a una persona específica" (una o varias).
 * - Solo aparecen personas en verde (vigentes / por vencer).
 * - Cada persona cuenta como 1 envío del cupo mensual.
 */
export function SendCredentialsModal({
  open,
  onClose,
  accountId,
  service,
  members,
  preselectIds,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  accountId: string;
  service: string;
  members: SendMember[];
  preselectIds?: string[];
  /** Se llama cada vez que se envía (o se abre WhatsApp) a una persona. */
  onSent?: () => void;
}) {
  const { refresh, waRemaining } = useWorkspace();
  const greens = useMemo(() => members.filter((m) => m.status !== "debe"), [members]);

  const [mode, setMode] = useState<"all" | "specific">("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [step, setStep] = useState<"choose" | "queue">("choose");
  const [queue, setQueue] = useState<SendMember[]>([]);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const initial = (preselectIds ?? []).filter((id) => greens.some((g) => g.id === id));
    setMode(initial.length > 0 ? "specific" : "all");
    setSelected(new Set(initial));
    setStep("choose");
    setQueue([]);
    setSent(new Set());
    setBusyId(null);
    setError(null);
    // Solo al abrir: no reiniciar si la lista se recarga mientras se envía.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const targets = mode === "all" ? greens : greens.filter((g) => selected.has(g.id));
  const notEnoughQuota = targets.length > waRemaining;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function confirm() {
    setError(null);
    setQueue(targets);
    setStep("queue");
  }

  async function sendTo(member: SendMember) {
    setBusyId(member.id);
    setError(null);
    // Se abre la pestaña de inmediato (con el clic) para que el navegador no la bloquee.
    const tab = window.open("about:blank", "_blank");
    try {
      const res = await fetch(`/api/accounts/${accountId}/send-credentials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: member.id }),
      });
      const data = (await res.json()) as SendResponse;
      await refresh();

      if (!data.ok) {
        tab?.close();
        setError(data.error || "No se pudo enviar.");
        return;
      }

      if (data.mode === "manual" && data.waMeUrl && tab) {
        tab.location.href = data.waMeUrl;
      } else {
        tab?.close();
      }
      setSent((prev) => new Set(prev).add(member.id));
      onSent?.();
    } catch {
      tab?.close();
      setError("Error de red al enviar.");
    } finally {
      setBusyId(null);
    }
  }

  const allSent = queue.length > 0 && queue.every((m) => sent.has(m.id));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Enviar notificaciones"
      description={
        step === "choose"
          ? `Se enviará por WhatsApp el correo y la clave vigentes de ${service}.`
          : "Abre WhatsApp para cada persona. Cada envío cuenta como 1 del cupo."
      }
    >
      {step === "choose" ? (
        <div className="space-y-4">
          <div className="space-y-2">
            <label
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm transition",
                mode === "all" ? "border-accent bg-accent-soft" : "border-card-border",
              )}
            >
              <input
                type="radio"
                name="send-mode"
                checked={mode === "all"}
                onChange={() => setMode("all")}
                className="accent-[var(--accent)]"
              />
              <span className="font-medium">Enviar a todos</span>
              <span className="ml-auto text-xs text-muted">{greens.length} en verde</span>
            </label>
            <label
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-sm transition",
                mode === "specific" ? "border-accent bg-accent-soft" : "border-card-border",
              )}
            >
              <input
                type="radio"
                name="send-mode"
                checked={mode === "specific"}
                onChange={() => setMode("specific")}
                className="accent-[var(--accent)]"
              />
              <span className="font-medium">Enviar a una persona específica</span>
            </label>
          </div>

          {mode === "specific" ? (
            <ul className="max-h-56 divide-y divide-card-border overflow-y-auto rounded-xl border border-card-border">
              {greens.length === 0 ? (
                <li className="px-3 py-3 text-sm text-muted">No hay personas en verde.</li>
              ) : (
                greens.map((m) => (
                  <li key={m.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm">
                      <input
                        type="checkbox"
                        checked={selected.has(m.id)}
                        onChange={() => toggle(m.id)}
                        className="accent-[var(--accent)]"
                      />
                      <span className="font-medium">{m.name}</span>
                      <span
                        className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-medium ${statusClass[m.status]}`}
                      >
                        {statusLabel[m.status]}
                      </span>
                    </label>
                  </li>
                ))
              )}
            </ul>
          ) : null}

          <p className="text-xs text-muted">
            Solo aparecen personas en verde. Se usarán {targets.length} envío
            {targets.length === 1 ? "" : "s"} · te quedan {waRemaining} este mes.
          </p>
          {notEnoughQuota ? (
            <p className="text-sm text-danger">No te alcanza el cupo para enviar a todos los elegidos.</p>
          ) : null}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-full border border-card-border bg-background py-2.5 text-sm transition hover:border-accent/40"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={targets.length === 0 || notEnoughQuota}
              onClick={confirm}
              className="flex-1 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-fg transition hover:brightness-110 disabled:opacity-60"
            >
              Confirmar
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <ul className="max-h-64 divide-y divide-card-border overflow-y-auto rounded-xl border border-card-border">
            {queue.map((m) => {
              const done = sent.has(m.id);
              return (
                <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div>
                    <p className="text-sm font-medium">{m.name}</p>
                    <p className="text-xs text-muted">{m.phone}</p>
                  </div>
                  <button
                    type="button"
                    disabled={done || busyId !== null}
                    onClick={() => void sendTo(m)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-70",
                      done ? "bg-success" : "bg-[#25D366]",
                    )}
                  >
                    {done ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Enviado
                      </>
                    ) : busyId === m.id ? (
                      "Abriendo…"
                    ) : (
                      "Enviar"
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          <div className="flex gap-2">
            {!allSent ? (
              <button
                type="button"
                onClick={() => setStep("choose")}
                className="flex-1 rounded-full border border-card-border bg-background py-2.5 text-sm transition hover:border-accent/40"
              >
                Volver
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-fg transition hover:brightness-110"
            >
              {allSent ? "Listo" : "Cerrar"}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
