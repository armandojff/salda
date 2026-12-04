"use client";

import { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";
import { AvisoButton } from "@/components/app/aviso-button";
import { ProviderBadge } from "@/components/app/provider-badge";
import { QuotaBadge } from "@/components/app/quota-badge";
import { useWorkspace } from "@/components/app/workspace-provider";
import { statusClass, statusLabel, type DebtorStatus } from "@/lib/demo-data";
import { formatPrice } from "@/lib/money";
import { cn } from "@/lib/utils";

type Row = {
  id: string;
  name: string;
  service: string;
  amount: number;
  dueDate: string;
  status: DebtorStatus;
};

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
  sent: boolean;
};

function Header({ subtitle }: { subtitle: string }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">Avisos</h1>
        <p className="mt-1 text-muted">{subtitle}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <QuotaBadge />
        <ProviderBadge />
      </div>
    </div>
  );
}

/** Plan Servicios: avisos de pago de hoy (1 día antes, el día y 1 día después). */
function ServiceReminders() {
  const { refresh, waRemaining } = useWorkspace();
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
      setError("Error de red.");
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
    // Se abre la pestaña con el clic para que el navegador no la bloquee.
    const tab = window.open("about:blank", "_blank");
    try {
      const res = await fetch("/api/reminders/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: r.memberId }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        mode?: "automatic" | "manual";
        waMeUrl?: string;
      };
      await refresh();

      if (!data.ok) {
        tab?.close();
        setError(data.error || "No se pudo enviar.");
        await load(true);
        return;
      }

      if (data.mode === "manual" && data.waMeUrl && tab) {
        tab.location.href = data.waMeUrl;
      } else {
        tab?.close();
      }
      await load(true);
    } catch {
      tab?.close();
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
        mensual.
      </p>

      {error ? <p className="text-sm text-danger">{error}</p> : null}

      {loading ? (
        <p className="text-sm text-muted">Cargando…</p>
      ) : reminders.length === 0 ? (
        <p className="text-sm text-muted">Hoy no hay avisos de pago por enviar.</p>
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
                    {r.service} · {r.phone} · vence {r.dueDate}
                    {r.amount > 0 ? ` · ${formatPrice(r.amount, r.rate)}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={r.sent || !available || busyId !== null || waRemaining <= 0}
                  onClick={() => void send(r)}
                  className={cn(
                    "inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-70",
                    r.sent ? "bg-success" : "bg-[#25D366]",
                  )}
                >
                  {r.sent ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Enviado
                    </>
                  ) : busyId === r.memberId ? (
                    "Abriendo…"
                  ) : waRemaining <= 0 ? (
                    "Sin cupo"
                  ) : (
                    "Enviar aviso"
                  )}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Plan Simple: sin cambios (deudores con aviso manual). */
function SimpleAvisos() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch("/api/debtors");
        const data = (await res.json()) as {
          ok: boolean;
          debtors?: Row[];
        };
        setRows((data.debtors || []).filter((d) => d.status !== "ok"));
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <Header subtitle="Envíos desde clientes reales en la base de datos." />

      {loading ? (
        <p className="text-sm text-muted">Cargando…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted">No hay pendientes de cobro.</p>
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
                  {d.service} · ${d.amount} · vence {d.dueDate}
                </p>
              </div>
              <AvisoButton target={{ kind: "debtor", id: d.id }} />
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
