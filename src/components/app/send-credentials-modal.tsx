"use client";

import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { ManualCredentialsList } from "@/components/app/manual-send";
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
  error?: string;
};

type RowStatus = "pending" | "sending" | "sent" | "error";

/**
 * Ventana de envío de credenciales vigentes.
 * Automático: el servidor envía (o mockea) y aquí solo se ve el resultado.
 * Manual: se abre WhatsApp persona por persona.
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
  /** Se llama cada vez que un envío a una persona termina bien. */
  onSent?: () => void;
}) {
  const { refresh, waRemaining, waSendMode } = useWorkspace();
  const manual = waSendMode === "manual";
  const [manualSent, setManualSent] = useState<string[]>([]);
  const greens = useMemo(() => members.filter((m) => m.status !== "debe"), [members]);

  const [mode, setMode] = useState<"all" | "specific">("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [step, setStep] = useState<"choose" | "sending" | "manual">("choose");
  const [queue, setQueue] = useState<SendMember[]>([]);
  const [rowStatus, setRowStatus] = useState<Record<string, RowStatus>>({});
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const initial = (preselectIds ?? []).filter((id) => greens.some((g) => g.id === id));
    setMode(initial.length > 0 ? "specific" : "all");
    setSelected(new Set(initial));
    setStep("choose");
    setQueue([]);
    setRowStatus({});
    setRowError({});
    setManualSent([]);
    setSending(false);
    setError(null);
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const targets = mode === "all" ? greens : greens.filter((g) => selected.has(g.id));
  const pendingCount = manual
    ? targets.filter((t) => !manualSent.includes(t.id)).length
    : targets.length;
  const notEnoughQuota = pendingCount > waRemaining;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function sendAll(list: SendMember[]) {
    setSending(true);
    setError(null);
    const status: Record<string, RowStatus> = {};
    const errors: Record<string, string> = {};
    for (const m of list) status[m.id] = "pending";
    setRowStatus({ ...status });

    for (const member of list) {
      status[member.id] = "sending";
      setRowStatus({ ...status });
      try {
        const res = await fetch(`/api/accounts/${accountId}/send-credentials`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ memberId: member.id, sendMode: "automatic" }),
        });
        const data = (await res.json()) as SendResponse;
        if (!data.ok) {
          status[member.id] = "error";
          errors[member.id] = data.error || "No se pudo enviar.";
          setRowStatus({ ...status });
          setRowError({ ...errors });
          continue;
        }
        status[member.id] = "sent";
        setRowStatus({ ...status });
        onSent?.();
      } catch {
        status[member.id] = "error";
        errors[member.id] = "Error de red al enviar.";
        setRowStatus({ ...status });
        setRowError({ ...errors });
      }
    }

    await refresh();
    setSending(false);
    const failed = list.filter((m) => status[m.id] === "error");
    if (failed.length === list.length) {
      setError("No se pudo enviar a nadie. Revisa el cupo o inténtalo de nuevo.");
    } else if (failed.length > 0) {
      setError(`Enviado a ${list.length - failed.length} · falló en ${failed.length}.`);
    }
  }

  async function confirm() {
    setError(null);
    setQueue(targets);
    if (manual) {
      setStep("manual");
      return;
    }
    setStep("sending");
    await sendAll(targets);
  }

  const allDone =
    queue.length > 0 &&
    !sending &&
    queue.every((m) => rowStatus[m.id] === "sent" || rowStatus[m.id] === "error");
  const allSent = queue.length > 0 && queue.every((m) => rowStatus[m.id] === "sent");
  const allManualSent = queue.length > 0 && queue.every((m) => manualSent.includes(m.id));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Enviar notificaciones"
      description={
        step === "choose"
          ? `Se enviará por WhatsApp el correo y la clave vigentes de ${service}.`
          : step === "manual"
            ? "Abre WhatsApp para cada persona y toca Enviar. Cada una cuenta como 1 envío del cupo."
            : "Cada persona cuenta como 1 envío del cupo mensual."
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
                className="size-4 shrink-0 accent-[var(--accent)]"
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
                className="size-4 shrink-0 accent-[var(--accent)]"
              />
              <span className="font-medium">Enviar a personas específicas</span>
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
                        className="size-4 shrink-0 accent-[var(--accent)]"
                      />
                      <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
                        <span className="block shrink-0 font-medium tabular-nums">{m.phone}</span>
                        <span className="block truncate text-muted">{m.name}</span>
                      </span>
                      <span
                        className={`ml-auto shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${statusClass[m.status]}`}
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
            Solo aparecen personas en verde. Se usarán {pendingCount} envío
            {pendingCount === 1 ? "" : "s"} · te quedan {waRemaining} este mes.
          </p>
          {greens.length === 0 && mode === "all" ? (
            <p className="text-sm text-muted">Esta cuenta no tiene personas al día a quienes enviar.</p>
          ) : null}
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
              onClick={() => void confirm()}
              className="flex-1 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-fg transition hover:brightness-110 disabled:opacity-60"
            >
              {manual ? "Continuar" : "Enviar"}
            </button>
          </div>
        </div>
      ) : step === "manual" ? (
        <div className="space-y-4">
          <ManualCredentialsList
            accountId={accountId}
            members={queue}
            sentIds={manualSent}
            onSent={(id) => {
              setManualSent((prev) => (prev.includes(id) ? prev : [...prev, id]));
              onSent?.();
            }}
          />
          <div className="flex gap-2">
            {!allManualSent ? (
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
              {allManualSent ? "Listo" : "Cerrar"}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <ul className="max-h-64 divide-y divide-card-border overflow-y-auto rounded-xl border border-card-border">
            {queue.map((m) => {
              const st = rowStatus[m.id] ?? "pending";
              return (
                <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium tabular-nums">{m.phone}</p>
                    <p className="truncate text-xs text-muted">{m.name}</p>
                    {st === "error" && rowError[m.id] ? (
                      <p className="mt-0.5 text-xs text-danger">{rowError[m.id]}</p>
                    ) : null}
                  </div>
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold",
                      st === "sent" && "bg-success/15 text-success",
                      st === "sending" && "bg-accent-soft text-foreground",
                      st === "pending" && "bg-surface text-muted",
                      st === "error" && "bg-danger/10 text-danger",
                    )}
                  >
                    {st === "sent" ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Enviado
                      </>
                    ) : st === "sending" ? (
                      "Enviando…"
                    ) : st === "error" ? (
                      "Falló"
                    ) : (
                      "En cola"
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          <div className="flex gap-2">
            {!sending && !allSent ? (
              <button
                type="button"
                onClick={() => {
                  setStep("choose");
                  setError(null);
                }}
                className="flex-1 rounded-full border border-card-border bg-background py-2.5 text-sm transition hover:border-accent/40"
              >
                Volver
              </button>
            ) : null}
            <button
              type="button"
              disabled={sending}
              onClick={onClose}
              className="flex-1 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-fg transition hover:brightness-110 disabled:opacity-60"
            >
              {sending ? "Enviando…" : allDone ? "Listo" : "Cerrar"}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
