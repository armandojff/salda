"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { AvisoButton } from "@/components/app/aviso-button";
import { ManualSendLink, useManualLinks } from "@/components/app/manual-send";
import { buildWaMeUrl } from "@/lib/whatsapp/message";
import { ProviderBadge } from "@/components/app/provider-badge";
import { QuotaBadge } from "@/components/app/quota-badge";
import { useWorkspace } from "@/components/app/workspace-provider";
import { formatDate, todayIso } from "@/components/ui/date-picker";
import { todayInVenezuela } from "@/lib/payment-status";
import { statusClass, statusLabel, type DebtorStatus } from "@/lib/demo-data";
import { formatPrice, formatUsd } from "@/lib/money";
import { cn } from "@/lib/utils";

type Row = {
  id: string;
  name: string;
  service: string;
  amount: number;
  dueDate: string;
  status: DebtorStatus;
  lastNotifiedAt?: string | null;
};

function notifiedToday(iso: string | null | undefined) {
  return Boolean(iso) && todayInVenezuela(new Date(iso!)).toISOString().slice(0, 10) === todayIso();
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-card-border px-4 py-10 text-center text-sm text-muted">
      {children}
    </div>
  );
}

type Reminder = {
  memberId: string;
  name: string;
  phone: string;
  service: string;
  dueDate: string;
  amount: number;
  rate: number | null;
  kind: "before" | "due" | "after";
  kindLabel: string;
  message: string;
  sent: boolean;
};

const MANUAL_HINT =
  "Se abrirá tu WhatsApp con el mensaje escrito. Toca Enviar allí y vuelve a Salda para seguir.";

function Header({ subtitle }: { subtitle: string }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">Avisos</h1>
        <p className="mt-1 text-muted">{subtitle}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <span className="hidden md:contents">
          <QuotaBadge />
        </span>
        <ProviderBadge />
      </div>
    </div>
  );
}

/** Plan Servicios: avisos de pago de hoy (1 día antes, el día y 1 día después). */
function ServiceReminders() {
  const { refresh, waRemaining, waSendMode } = useWorkspace();
  const manual = waSendMode === "manual";
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [available, setAvailable] = useState(true);
  const [fromHour, setFromHour] = useState(12);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/reminders");
      const data = (await res.json()) as {
        ok: boolean;
        available?: boolean;
        availableFromHour?: number;
        reminders?: Reminder[];
        error?: string;
      };
      if (!data.ok) {
        setError(data.error || "No se pudieron cargar los avisos.");
        return;
      }
      setAvailable(Boolean(data.available));
      setFromHour(data.availableFromHour ?? 12);
      setReminders(data.reminders || []);
    } catch {
      setError("No hay conexión. Revisa tu internet e inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function send(r: Reminder) {
    setBusyId(r.memberId);
    setError(null);
    try {
      const res = await fetch("/api/reminders/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: r.memberId, sendMode: "automatic" }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
      };
      await refresh();

      if (!data.ok) {
        setError(data.error || "No se pudo enviar.");
        await load(true);
        return;
      }

      await load(true);
    } catch {
      setError("Error de red al enviar.");
    } finally {
      setBusyId(null);
    }
  }

  const pending = reminders.filter((r) => !r.sent).length;

  return (
    <div className="space-y-6">
      <Header subtitle="Avisos de pago de hoy: 1 día antes, el día que vence y 1 día después." />

      {!available ? (
        <div className="rounded-2xl border border-card-border bg-card px-4 py-3 text-sm text-muted">
          Los avisos de hoy se habilitan desde las {fromHour}:00 (hora de Venezuela).
        </div>
      ) : null}

      <p className="text-xs text-muted">
        Cada persona recibe solo 3 avisos por vencimiento. Cada envío cuenta como 1 del cupo
        mensual.{manual ? ` ${MANUAL_HINT}` : ""}
      </p>

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}{" "}
          <button type="button" className="underline" onClick={() => void load()}>
            Actualizar
          </button>
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-muted">Cargando…</p>
      ) : reminders.length === 0 ? (
        error ? null : <Empty>Hoy no hay avisos de pago por enviar.</Empty>
      ) : (
        <>
          {available ? (
            <p className="text-sm text-muted">
              {pending === 0 ? "Ya enviaste todos los avisos de hoy." : `${pending} por enviar hoy.`}
            </p>
          ) : null}
          <ul className="space-y-3">
            {reminders.map((r) => (
              <li
                key={`${r.memberId}-${r.kind}`}
                className="flex flex-col gap-3 rounded-2xl border border-card-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{r.name}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        r.kind === "before" ? statusClass.pronto : statusClass.debe
                      }`}
                    >
                      {r.kindLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted">
                    {r.service} · {r.phone} · vence {formatDate(r.dueDate)}
                    {r.amount > 0 ? ` · ${formatPrice(r.amount, r.rate)}` : ""}
                  </p>
                </div>
                {manual && available ? (
                  <ManualSendLink
                    href={buildWaMeUrl(r.phone, r.message)}
                    endpoint="/api/reminders/send"
                    body={{ memberId: r.memberId }}
                    sent={r.sent}
                    onSent={() =>
                      setReminders((prev) =>
                        prev.map((x) => (x.memberId === r.memberId ? { ...x, sent: true } : x)),
                      )
                    }
                    onError={(message) => {
                      setError(message);
                      if (message) void load(true);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    disabled={r.sent || !available || busyId !== null || waRemaining <= 0}
                    onClick={() => void send(r)}
                    className={cn(
                      "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-70 sm:py-2",
                      r.sent ? "bg-success dark:text-background" : "bg-[#25D366]",
                    )}
                  >
                    {r.sent ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Enviado
                      </>
                    ) : busyId === r.memberId ? (
                      "Enviando…"
                    ) : waRemaining <= 0 ? (
                      "Sin cupo"
                    ) : (
                      manual ? "Abrir WhatsApp" : "Enviar aviso"
                    )}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Plan Simple: clientes con pago pendiente o por vencer. */
function SimpleAvisos() {
  const manual = useWorkspace().waSendMode === "manual";
  const { links, error: linksError } = useManualLinks(manual ? "/api/whatsapp/links" : null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/debtors");
        const data = (await res.json()) as {
          ok: boolean;
          debtors?: Row[];
        };
        if (!data.ok) throw new Error("debtors");
        setRows((data.debtors || []).filter((d) => d.status !== "ok"));
        setFailed(false);
      } catch {
        setFailed(true);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [tick]);

  return (
    <div className="space-y-6">
      <Header subtitle="Clientes que deben o están por vencer." />

      {manual && rows.length > 0 ? <p className="text-xs text-muted">{MANUAL_HINT}</p> : null}
      {linksError ? <p className="text-sm text-danger">{linksError}</p> : null}

      {loading ? (
        <p className="text-sm text-muted">Cargando…</p>
      ) : failed ? (
        <p role="alert" className="text-sm text-danger">
          No se pudieron cargar los avisos.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              setLoading(true);
              setTick((t) => t + 1);
            }}
          >
            Reintentar
          </button>
        </p>
      ) : rows.length === 0 ? (
        <Empty>No hay pendientes de cobro.</Empty>
      ) : (
        <ul className="space-y-3">
          {rows.map((d) => (
            <li
              key={d.id}
              className="flex flex-col gap-3 rounded-2xl border border-card-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{d.name}</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusClass[d.status]}`}
                  >
                    {statusLabel[d.status]}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {d.service} · {formatUsd(d.amount)} · vence {formatDate(d.dueDate)}
                </p>
              </div>
              <AvisoButton
                target={{ kind: "debtor", id: d.id }}
                waMeUrl={links[d.id]}
                sentToday={notifiedToday(d.lastNotifiedAt)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AvisosPage() {
  const { planId, loading } = useWorkspace();
  if (loading) return <p className="text-sm text-muted">Cargando…</p>;
  return planId === "streaming" ? <ServiceReminders /> : <SimpleAvisos />;
}
