"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { todayInVenezuela } from "@/lib/payment-status";
import { cn } from "@/lib/utils";
import { revealInModal } from "@/lib/viewport";

const DAY_MS = 86_400_000;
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
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const WEEKDAYS_SHORT = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const WEEK_HEAD = ["lu", "ma", "mi", "ju", "vi", "sá", "do"];

/* ───── Utilidades de fecha (YYYY-MM-DD, siempre en UTC para evitar desfases) ───── */

function parseIso(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function toIso(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Hoy en Venezuela (YYYY-MM-DD). */
export function todayIso() {
  return toIso(todayInVenezuela().getTime());
}

/** Suma días a una fecha ISO. */
export function addDaysIso(iso: string, days: number) {
  return toIso(parseIso(iso) + days * DAY_MS);
}

export function addMonthsIso(iso: string, months: number) {
  const x = new Date(parseIso(iso));
  const y = x.getUTCFullYear();
  const m = x.getUTCMonth() + months;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return toIso(Date.UTC(y, m, Math.min(x.getUTCDate(), last)));
}

/** "vie 1 ene 2027" */
export function formatLongDate(iso: string) {
  const x = new Date(parseIso(iso));
  return `${WEEKDAYS_SHORT[x.getUTCDay()]} ${x.getUTCDate()} ${MONTHS_SHORT[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
}

/** "1 ene 2027" */
export function formatDate(iso: string) {
  const x = new Date(parseIso(iso));
  return `${x.getUTCDate()} ${MONTHS_SHORT[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
}

/** "1 ene" */
export function formatShortDate(iso: string) {
  const x = new Date(parseIso(iso));
  return `${x.getUTCDate()} ${MONTHS_SHORT[x.getUTCMonth()]}`;
}

/** Días desde hoy (Venezuela) hasta la fecha: 0 = hoy, negativo = ya pasó. */
export function daysFromToday(iso: string) {
  return Math.round((parseIso(iso) - parseIso(todayIso())) / DAY_MS);
}

/**
 * Calendario propio de Salda: se despliega dentro del formulario (no flota),
 * por eso funciona igual en móvil y escritorio. Guarda el valor en un input oculto
 * con `name`, así que se lee con FormData como cualquier otro campo.
 */
export function DatePicker({
  name,
  label,
  defaultValue = "",
  min,
  autoOpen = false,
  onChange,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  /** Fecha mínima permitida (YYYY-MM-DD). */
  min?: string;
  /** Abre el calendario solo (útil cuando el formulario solo tiene la fecha). */
  autoOpen?: boolean;
  onChange?: (iso: string) => void;
}) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => {
    const base = defaultValue || min || todayIso();
    const [y, m] = base.split("-").map(Number);
    return { y, m: m - 1 };
  });
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const today = todayIso();

  useEffect(() => {
    if (!autoOpen) return;
    const t = setTimeout(() => setOpen(true), 380);
    return () => clearTimeout(t);
  }, [autoOpen]);

  // Tras cambiar de mes con el teclado, enfoca el día que corresponde.
  useEffect(() => {
    if (!pendingFocus.current) return;
    const el = rootRef.current?.querySelector<HTMLButtonElement>(
      `[data-day="${pendingFocus.current}"]`,
    );
    pendingFocus.current = null;
    el?.focus();
  }, [view]);

  function toggle() {
    if (!open) {
      const base = value || min || today;
      const [y, m] = base.split("-").map(Number);
      setView({ y, m: m - 1 });
      setTimeout(() => {
        const panel = rootRef.current?.querySelector("[data-panel]");
        if (panel && !revealInModal(panel, 8)) {
          panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      }, 320);
    }
    setOpen((v) => !v);
  }

  function pick(iso: string) {
    setValue(iso);
    onChange?.(iso);
    const [y, m] = iso.split("-").map(Number);
    setView({ y, m: m - 1 });
    setTimeout(() => {
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    }, 220);
  }

  function shiftMonth(delta: number) {
    setView((v) => {
      const d = new Date(Date.UTC(v.y, v.m + delta, 1));
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
    });
  }

  function onDayKey(e: KeyboardEvent<HTMLButtonElement>, iso: string) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const target = addDaysIso(iso, step);
    const [y, m] = target.split("-").map(Number);
    if (y !== view.y || m - 1 !== view.m) {
      pendingFocus.current = target;
      setView({ y, m: m - 1 });
    } else {
      rootRef.current?.querySelector<HTMLButtonElement>(`[data-day="${target}"]`)?.focus();
    }
  }

  const cells = useMemo(() => {
    const offset = (new Date(Date.UTC(view.y, view.m, 1)).getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
    const prefix = `${view.y}-${String(view.m + 1).padStart(2, "0")}`;
    const focusIso = value.startsWith(prefix)
      ? value
      : today.startsWith(prefix)
        ? today
        : `${prefix}-01`;
    return {
      offset,
      focusIso,
      days: Array.from({ length: count }, (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`),
    };
  }, [view, value, today]);

  const shortcuts: Array<[string, string]> = [
    ["Hoy", today],
    ["En 1 semana", addDaysIso(today, 7)],
    ["En 1 mes", addMonthsIso(today, 1)],
    ["En 3 meses", addMonthsIso(today, 3)],
  ];

  return (
    <div ref={rootRef} className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input type="hidden" name={name} value={value} />

      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={`${label}: ${value ? formatLongDate(value) : "Elegir fecha"}`}
        aria-haspopup="dialog"
        className={cn(
          "flex w-full items-center justify-between gap-3 rounded-xl border bg-background px-3 py-2.5 text-left text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-accent",
          open ? "border-accent" : "border-card-border hover:border-accent/50",
        )}
      >
        <span className={cn(value ? "font-semibold" : "text-muted")}>
          {value ? formatLongDate(value) : "Elegir fecha"}
        </span>
        <CalendarDays className={cn("h-4 w-4", open ? "text-accent" : "text-muted")} />
      </button>

      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden" inert={!open}>
          <div
            data-panel
            className={cn(
              "mt-2 rounded-xl border border-card-border bg-background/70 p-2 sm:p-3 transition duration-300",
              open ? "translate-y-0 opacity-100" : "-translate-y-1.5 opacity-0",
            )}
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

            <div className="grid grid-cols-7 gap-0.5 text-center">
              {WEEK_HEAD.map((w) => (
                <span key={w} className="py-1 text-[11px] font-bold uppercase text-muted">
                  {w}
                </span>
              ))}
            </div>

            <div
              key={`${view.y}-${view.m}`}
              className="animate-day-fade grid grid-cols-7 gap-0.5 text-center"
            >
              {Array.from({ length: cells.offset }, (_, i) => (
                <span key={`b${i}`} />
              ))}
              {cells.days.map((iso) => {
                const disabled = Boolean(min && iso < min);
                const selected = iso === value;
                return (
                  <button
                    key={iso}
                    type="button"
                    data-day={iso}
                    disabled={disabled}
                    tabIndex={iso === cells.focusIso ? 0 : -1}
                    aria-label={formatLongDate(iso)}
                    aria-pressed={selected}
                    onClick={() => pick(iso)}
                    onKeyDown={(e) => onDayKey(e, iso)}
                    className={cn(
                      "mx-auto aspect-square w-full max-w-[40px] rounded-full text-[13px] outline-none transition focus-visible:ring-2 focus-visible:ring-accent sm:max-w-[42px] sm:text-[13.5px]",
                      selected
                        ? "bg-accent font-bold text-accent-fg"
                        : "hover:scale-105 hover:bg-accent-soft",
                      iso === today && !selected && "ring-1 ring-inset ring-muted",
                      disabled && "cursor-not-allowed opacity-30 hover:scale-100 hover:bg-transparent",
                    )}
                  >
                    {Number(iso.slice(8))}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-dashed border-card-border pt-3">
              {shortcuts.map(([text, iso]) => (
                <button
                  key={text}
                  type="button"
                  disabled={Boolean(min && iso < min)}
                  onClick={() => pick(iso)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-35",
                    iso === value
                      ? "border-transparent bg-accent text-accent-fg"
                      : "border-card-border bg-card hover:border-accent/60",
                  )}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
