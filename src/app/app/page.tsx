"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { FirstSteps } from "@/components/app/first-steps";
import { useWorkspace } from "@/components/app/workspace-provider";
import { daysFromToday } from "@/components/ui/date-picker";
import { formatBs, formatUsd, usdToBs } from "@/lib/money";
import {
  monthStart,
  round2,
  shiftMonth,
  type RenewalsDashboard,
} from "@/lib/renewals";
import { rememberServicesIntent } from "@/lib/services-link";
import { cn } from "@/lib/utils";

const PREVIEW = 6;
const LOAD_ERROR = "No se pudo cargar el resumen.";
const card = "rounded-2xl border border-card-border bg-card";
const COLORS = { collected: "bg-success", overdue: "bg-danger", upcoming: "bg-foreground/20" };

const monthName = (month: string) =>
  monthStart(month).toLocaleDateString("es", { month: "long", timeZone: "UTC" });
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00.000Z`)
    .toLocaleDateString("es", { day: "numeric", month: "short", timeZone: "UTC" })
    .replace(".", "");
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

async function fetchDashboard(month: string | null) {
  const res = await fetch(`/api/renewals${month ? `?month=${month}` : ""}`);
  const data = (await res.json()) as { ok: boolean; dashboard?: RenewalsDashboard };
  if (!data.ok || !data.dashboard) throw new Error("dashboard");
  return data.dashboard;
}

function Bar({
  parts,
  max,
  className,
}: {
  parts: { value: number; color: string }[];
  max: number;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("flex gap-0.5 overflow-hidden rounded-full", className)}>
      {parts
        .filter((p) => p.value > 0)
        .map((p) => (
          <span
            key={p.color}
            className={cn("h-full min-w-[3px] transition-[width] duration-300", p.color)}
            style={{ width: `${(p.value / max) * 100}%` }}
          />
        ))}
    </div>
  );
}

const partsOf = (x: { collected: number; overdue: number; upcoming: number }) => [
  { value: x.collected, color: COLORS.collected },
  { value: x.overdue, color: COLORS.overdue },
  { value: x.upcoming, color: COLORS.upcoming },
];

export default function DashboardPage() {
  const { planId, planName, price, waRemaining, rate, loading } = useWorkspace();
  const [data, setData] = useState<RenewalsDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [service, setService] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const latest = useRef(0);
  const historyRef = useRef<HTMLElement>(null);

  const load = useCallback(async (month: string | null) => {
    const ticket = ++latest.current;
    try {
      const next = await fetchDashboard(month);
      if (ticket !== latest.current) return;
      setData(next);
      setError(null);
    } catch {
      if (ticket === latest.current) setError(LOAD_ERROR);
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    const ticket = ++latest.current;
    fetchDashboard(null).then(
      (next) => {
        if (ticket !== latest.current) return;
        setData(next);
        setError(null);
      },
      () => {
        if (ticket === latest.current) setError(LOAD_ERROR);
      },
    );
  }, [loading, planId]);

  async function dismissGuide() {
    setData((prev) => (prev ? { ...prev, guide: null } : prev));
    await fetch("/api/guide", { method: "POST" }).catch(() => undefined);
  }

  function goTo(month: string) {
    setService(null);
    setShowAll(false);
    void load(month);
  }

  const streaming = planId === "streaming";
  const live = data ? data.month === data.currentMonth : true;
  const expected = data ? round2(data.collected + data.overdue + data.upcoming) : 0;
  const bs = data ? usdToBs(data.collected, rate.value) : null;
  const selected = data?.services.find((s) => s.key === service) ?? null;
  const history = data
    ? data.renewals.filter((r) => !selected || r.serviceKey === selected.key)
    : [];
  const shown = showAll ? history : history.slice(0, PREVIEW);
  const max = Math.max(
    0.01,
    ...(data?.services.map((s) => s.collected + s.overdue + s.upcoming) ?? []),
  );
  const arrow =
    "inline-flex h-9 w-9 items-center sm:h-8 sm:w-8 justify-center rounded-full hover:bg-accent-soft disabled:opacity-30 disabled:hover:bg-transparent";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 pb-1">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-muted">
            Modo {planName} · ${price}/mes
          </p>
        </div>
        {data ? (
          <div className="inline-flex items-center gap-1 rounded-full border border-card-border bg-card p-0.5">
            <button
              type="button"
              aria-label="Mes anterior"
              disabled={data.month <= data.firstMonth}
              onClick={() => goTo(shiftMonth(data.month, -1))}
              className={arrow}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-32 text-center text-sm font-semibold capitalize">
              {monthName(data.month)} {data.month.slice(0, 4)}
            </span>
            <button
              type="button"
              aria-label="Mes siguiente"
              disabled={live}
              onClick={() => goTo(shiftMonth(data.month, 1))}
              className={arrow}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}{" "}
          <button type="button" className="underline" onClick={() => void load(data?.month ?? null)}>
            Reintentar
          </button>
        </p>
      ) : null}

      {!data ? (
        error ? null : <p className="text-sm text-muted">Cargando…</p>
      ) : (
        <>
          {data.guide ? <FirstSteps guide={data.guide} onDismiss={() => void dismissGuide()} /> : null}
          <div className={cn(card, "flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 text-sm")}>
            {[
              { n: data.stats.debe, label: data.stats.debe === 1 ? "debe" : "deben", c: "text-danger" },
              { n: data.stats.pronto, label: "por vencer", c: "text-warning" },
              { n: data.stats.ok, label: "al día", c: "text-success" },
              { n: waRemaining, label: waRemaining === 1 ? "aviso WA" : "avisos WA", c: "" },
            ].map((s) => (
              <span key={s.label}>
                <b className={cn("mr-1.5 font-display text-lg font-semibold", s.c)}>{s.n}</b>
                {s.label}
              </span>
            ))}
            <Link
              href="/app/avisos"
              className="ml-auto rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg"
            >
              Ir a avisos
            </Link>
          </div>

          <section className={cn(card, "p-5")}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Cobrado en {monthName(data.month)}
                </h2>
                <p className="mt-1 font-display text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">
                  {formatUsd(data.collected)}
                  {bs !== null && data.collected > 0 ? (
                    <span className="block font-sans text-sm sm:ml-2 sm:inline font-normal tracking-normal text-muted">
                      ≈ {formatBs(bs)}
                    </span>
                  ) : null}
                </p>
                <p className="mt-2 text-sm text-muted">
                  <span className="text-foreground">
                    {plural(data.count, "renovación", "renovaciones")}
                  </span>
                  {" · "}
                  {data.change === null ? (
                    data.firstMonth === data.currentMonth ? (
                      "La comparación aparece el próximo mes"
                    ) : (
                      "Sin cobros previos para comparar"
                    )
                  ) : (
                    <>
                      <span
                        className={cn(
                          "font-semibold",
                          data.change > 0 && "text-success",
                          data.change < 0 && "text-danger",
                        )}
                      >
                        {data.change > 0 ? "▲" : data.change < 0 ? "▼" : "="}{" "}
                        {Math.abs(data.change)}%
                      </span>{" "}
                      frente a {monthName(shiftMonth(data.month, -1))}
                      {live ? " a esta fecha" : ""}
                    </>
                  )}
                </p>
              </div>
              {live && expected > 0 ? (
                <div className="sm:text-right">
                  <p className="font-display text-2xl font-semibold tabular-nums">
                    {Math.floor((data.collected / expected) * 100)}%
                  </p>
                  <p className="text-sm text-muted">de {formatUsd(expected)} esperados</p>
                </div>
              ) : null}
            </div>

            {live && expected > 0 ? (
              <>
                <Bar parts={partsOf(data)} max={expected} className="mt-4 h-3.5 bg-accent-soft" />
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted">
                  {[
                    { label: "Cobrado", value: data.collected, color: COLORS.collected },
                    { label: "Vencido", value: data.overdue, color: COLORS.overdue },
                    { label: "Vence antes de fin de mes", value: data.upcoming, color: COLORS.upcoming },
                  ].map((l) => (
                    <span key={l.label} className="inline-flex items-center gap-1.5">
                      <span className={cn("h-2.5 w-2.5 rounded-sm", l.color)} />
                      {l.label} <b className="text-foreground tabular-nums">{formatUsd(l.value)}</b>
                    </span>
                  ))}
                </div>
              </>
            ) : null}
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <section className={cn(card, "p-4")}>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold">Por servicio</h2>
                {data.services.length > 0 ? (
                  <span className="text-xs text-muted">Toca uno para ver el detalle</span>
                ) : null}
              </div>
              {data.services.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">
                  {live
                    ? "Aquí verás cuánto aporta cada servicio cuando haya cobros o vencimientos este mes."
                    : "No hubo renovaciones en este mes."}
                </p>
              ) : (
                <div className="-mx-2">
                  {data.services.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      aria-pressed={selected?.key === s.key}
                      onClick={() => {
                        const next = selected?.key === s.key ? null : s.key;
                        setService(next);
                        setShowAll(false);
                        // En una sola columna el detalle queda debajo de la lista.
                        if (next && window.matchMedia("(max-width: 1023px)").matches) {
                          setTimeout(
                            () => historyRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
                            50,
                          );
                        }
                      }}
                      className={cn(
                        "block w-full rounded-xl border border-transparent px-2 py-2.5 text-left transition hover:bg-accent-soft",
                        selected?.key === s.key && "border-foreground/25 bg-accent-soft",
                      )}
                    >
                      <span className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                        <span className="min-w-0 break-words font-semibold">
                          {s.name}{" "}
                          {s.count > 0 ? (
                            <span className="text-xs font-normal text-muted">
                              {s.unitPrice !== null
                                ? `${s.count} × ${formatUsd(s.unitPrice)}`
                                : plural(s.count, "renovación", "renovaciones")}
                            </span>
                          ) : null}
                        </span>
                        <span className="tabular-nums">
                          <b>{formatUsd(s.collected)}</b>
                          {s.overdue > 0 ? (
                            <span className="text-xs text-danger"> · {formatUsd(s.overdue)} vencido</span>
                          ) : null}
                        </span>
                      </span>
                      <Bar parts={partsOf(s)} max={max} className="h-2" />
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section ref={historyRef} className={cn(card, "scroll-mb-20 overflow-hidden")}>
              <div className="flex items-center justify-between gap-2 border-b border-card-border px-4 py-3">
                <h2 className="min-w-0 truncate font-display text-lg font-semibold">
                  {selected ? `Renovaciones de ${selected.name}` : "Últimas renovaciones"}
                </h2>
                {selected ? (
                  <button
                    type="button"
                    onClick={() => setService(null)}
                    className="shrink-0 rounded-full border border-card-border px-3 py-1 text-xs font-semibold hover:bg-accent-soft"
                  >
                    Ver todos
                  </button>
                ) : (
                  <span className="shrink-0 text-xs text-muted">{history.length} en total</span>
                )}
              </div>
              {history.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted">
                  {live
                    ? streaming
                      ? "Todavía no hay renovaciones. Aparecerán aquí cuando renueves a una persona."
                      : "Todavía no hay renovaciones. Aparecerán aquí cuando marques un pago."
                    : "No hubo renovaciones en este mes."}
                </p>
              ) : (
                <ul className={cn("divide-y divide-card-border", showAll && "lg:max-h-96 lg:overflow-y-auto")}>
                  {shown.map((r) => (
                    <li key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{r.name}</p>
                        <p className="truncate text-xs text-muted">
                          {r.service} · {shortDate(r.paidOn)}
                        </p>
                      </div>
                      <b className="tabular-nums">{formatUsd(r.amount)}</b>
                    </li>
                  ))}
                </ul>
              )}
              {history.length > PREVIEW ? (
                <div className="border-t border-card-border p-2 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAll((v) => !v)}
                    className="rounded-full px-3 py-1.5 text-sm font-semibold text-muted hover:bg-accent-soft hover:text-foreground"
                  >
                    {showAll ? "Ver menos" : "Ver historial completo"}
                  </button>
                </div>
              ) : null}
            </section>
          </div>

          {data.urgent.length > 0 ? (
            <section className={card}>
              <h2 className="border-b border-card-border px-4 py-3 font-display text-lg font-semibold">
                Urgentes
              </h2>
              <ul className="divide-y divide-card-border">
                {data.urgent.map((d) => {
                  const late = -daysFromToday(d.dueDate);
                  // En Servicios solo hay aviso hasta un día después del vencimiento.
                  const canNotify = !streaming || late <= 1;
                  return (
                  <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{d.name}</p>
                      <p className="text-sm text-muted">
                        {d.service} · {formatUsd(d.amount)}
                        {d.dueDate ? (
                          <span className="text-danger">
                            {" · "}
                            {late <= 0 ? "vence hoy" : late === 1 ? "venció ayer" : `hace ${late} días`}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <Link
                      href={canNotify ? "/app/avisos" : "/app/servicios"}
                      onClick={() => {
                        if (!canNotify) rememberServicesIntent({ person: d.name });
                      }}
                      className="shrink-0 rounded-full bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg sm:px-3 sm:py-1.5"
                    >
                      {canNotify ? "Avisar" : "Ver"}
                    </Link>
                  </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          <p className="text-xs text-muted">
            Montos estimados: cada renovación suma el{" "}
            {streaming ? "precio que tenía el servicio" : "monto que tenía el cliente"} ese día.
          </p>
        </>
      )}
    </div>
  );
}
