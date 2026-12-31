"use client";

import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  addDaysIso,
  formatLongDate,
  formatShortDate,
  todayIso,
} from "@/components/ui/date-picker";
import { cn } from "@/lib/utils";

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const WEEK_HEAD = ["lu", "ma", "mi", "ju", "vi", "sá", "do"];

function parts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m: m - 1, d };
}

function weekday(iso: string) {
  const { y, m, d } = parts(iso);
  return new Date(Date.UTC(y, m, d)).getUTCDay();
}

function endOfMonth(iso: string) {
  const { y, m } = parts(iso);
  return new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);
}

type Preset = { label: string; from: string; to: string };

function buildPresets(today: string): Preset[] {
  const wd = weekday(today);
  const toFri = (5 - wd + 7) % 7;
  const toSun = (7 - wd) % 7;
  const list: Preset[] = [
    { label: "Hoy", from: today, to: today },
    { label: "Mañana", from: addDaysIso(today, 1), to: addDaysIso(today, 1) },
  ];
  if (toFri > 0) list.push({ label: "Hoy → viernes", from: today, to: addDaysIso(today, toFri) });
  if (toSun > 0) list.push({ label: "Esta semana", from: today, to: addDaysIso(today, toSun) });
  list.push(
    { label: "Próx. 7 días", from: today, to: addDaysIso(today, 7) },
    { label: "Este mes", from: today, to: endOfMonth(today) },
    { label: "Ya vencidos", from: addDaysIso(today, -365), to: addDaysIso(today, -1) },
  );
  return list;
}

/**
 * Selector de rango de fechas con el mismo estilo del calendario de Salda.
 * Se abre como un panel flotante: toca el día inicial y luego el final.
 * Trae atajos como "Hoy → viernes" o "Esta semana".
 */
export function DateRangePicker({
  from,
  to,
  onChange,
}: {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
}) {
  const today = todayIso();
  const presets = useMemo(() => buildPresets(today), [today]);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [view, setView] = useState(() => {
    const { y, m } = parts(from || today);
    return { y, m };
  });
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  function close() {
    setOpen(false);
    setAnchor(null);
    setHover(null);
  }

  useEffect(() => {
    if (!open) return;
    // En el teléfono el panel puede abrirse por debajo de la pantalla.
    if (window.matchMedia("(max-width: 767px)").matches) {
      panelRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    function onDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) close();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    if (!open) {
      const { y, m } = parts(to || from || today);
      setView({ y, m });
    }
    if (open) close();
    else setOpen(true);
  }

  function shiftMonth(delta: number) {
    setView((v) => {
      const d = new Date(Date.UTC(v.y, v.m + delta, 1));
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
    });
  }

  function pick(iso: string) {
    if (!anchor) {
      setAnchor(iso);
      return;
    }
    const [lo, hi] = anchor <= iso ? [anchor, iso] : [iso, anchor];
    onChange(lo, hi);
    close();
  }

  function applyPreset(p: Preset) {
    onChange(p.from, p.to);
    close();
  }

  // Rango que se pinta: la vista previa mientras se elige el final, o la selección guardada.
  const shown: [string, string] | null = anchor
    ? hover
      ? anchor <= hover
        ? [anchor, hover]
        : [hover, anchor]
      : [anchor, anchor]
    : from && to
      ? [from, to]
      : null;

  const cells = useMemo(() => {
    const offset = (new Date(Date.UTC(view.y, view.m, 1)).getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
    const prefix = `${view.y}-${String(view.m + 1).padStart(2, "0")}`;
    return {
      offset,
      days: Array.from({ length: count }, (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`),
    };
  }, [view]);

  const preset = from && to ? presets.find((p) => p.from === from && p.to === to) : undefined;
  const label = !from
    ? "Cualquier fecha"
    : preset
      ? preset.label
      : from === to
        ? formatLongDate(from)
        : `${formatShortDate(from)} → ${formatShortDate(to)}`;
  const spanDays = from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1 : 0;

  return (
    <div ref={rootRef} className="lg:relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          "flex w-full items-center gap-2.5 rounded-xl border bg-background px-3 py-2.5 text-left text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-accent",
          open ? "border-accent ring-2 ring-accent/25" : "border-card-border hover:border-accent/50",
        )}
      >
        <CalendarDays className={cn("h-4 w-4 shrink-0", open ? "text-accent" : "text-muted")} />
        <span className={cn("min-w-0 flex-1 truncate", from ? "font-semibold" : "text-muted")}>
          {label}
        </span>
        {from ? (
          <span
            role="button"
            tabIndex={0}
            aria-label="Quitar filtro de fecha"
            onClick={(e) => {
              e.stopPropagation();
              onChange("", "");
              close();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                onChange("", "");
                close();
              }
            }}
            className="tap-area grid h-5 w-5 shrink-0 cursor-pointer place-items-center rounded-full bg-card-border/60 text-muted transition hover:bg-accent hover:text-accent-fg"
          >
            <X className="h-3 w-3" />
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Elegir rango de fechas"
          className="animate-pop absolute left-0 right-0 z-30 mt-2 scroll-mb-24 scroll-mt-20 rounded-2xl border border-card-border bg-card p-3.5 shadow-[0_24px_50px_-24px_rgba(0,0,0,0.55)] sm:left-auto sm:w-[340px] lg:right-0 lg:top-full"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Mes anterior"
              className="tap-area grid h-8 w-8 place-items-center rounded-full border border-card-border bg-card transition hover:border-accent hover:text-accent"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <p className="font-display text-[15px] font-semibold capitalize tracking-tight">
              {MONTHS[view.m]} {view.y}
            </p>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Mes siguiente"
              className="tap-area grid h-8 w-8 place-items-center rounded-full border border-card-border bg-card transition hover:border-accent hover:text-accent"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center">
            {WEEK_HEAD.map((w) => (
              <span key={w} className="py-1 text-[11px] font-bold uppercase text-muted">
                {w}
              </span>
            ))}
          </div>

          <div
            key={`${view.y}-${view.m}`}
            className="animate-day-fade grid grid-cols-7 text-center"
            onMouseLeave={() => setHover(null)}
          >
            {Array.from({ length: cells.offset }, (_, i) => (
              <span key={`b${i}`} />
            ))}
            {cells.days.map((iso, i) => {
              const col = (cells.offset + i) % 7;
              const lo = shown?.[0];
              const hi = shown?.[1];
              const isStart = lo === iso;
              const isEnd = hi === iso;
              const inside = Boolean(lo && hi && iso > lo && iso < hi);
              const single = lo === hi;
              const edge = isStart || isEnd;
              return (
                <div key={iso} className="relative h-10">
                  {inside || (edge && !single) ? (
                    <span
                      aria-hidden
                      className={cn(
                        "absolute inset-y-[3px] bg-accent-soft",
                        inside ? "inset-x-0" : isStart ? "left-1/2 right-0" : "left-0 right-1/2",
                        inside && col === 0 && "rounded-l-full",
                        inside && col === 6 && "rounded-r-full",
                      )}
                    />
                  ) : null}
                  <button
                    type="button"
                    data-day={iso}
                    aria-label={formatLongDate(iso)}
                    aria-pressed={edge}
                    onClick={() => pick(iso)}
                    onMouseEnter={() => setHover(iso)}
                    className={cn(
                      "relative z-10 mx-auto grid h-9 w-9 place-items-center rounded-full text-[13px] outline-none transition focus-visible:ring-2 focus-visible:ring-accent",
                      edge ? "bg-accent font-bold text-accent-fg" : "hover:bg-accent-soft",
                      iso === today && !edge && "ring-1 ring-inset ring-muted",
                    )}
                  >
                    {Number(iso.slice(8))}
                  </button>
                </div>
              );
            })}
          </div>

          <p className="mt-2 min-h-5 text-xs text-muted">
            {anchor ? (
              "Ahora toca el día final."
            ) : !from ? (
              "Toca el día inicial y luego el final."
            ) : (
              <>
                <span className="font-semibold text-foreground">{label}</span> · {spanDays} día
                {spanDays === 1 ? "" : "s"}
              </>
            )}
          </p>

          <div className="mt-2 flex flex-wrap gap-1.5 border-t border-dashed border-card-border pt-3">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyPreset(p)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                  from === p.from && to === p.to
                    ? "border-transparent bg-accent text-accent-fg"
                    : "border-card-border bg-card hover:border-accent/60",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
