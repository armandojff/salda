"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Check, Coins, KeyRound, LogOut } from "lucide-react";
import { logout } from "@/components/app/app-shell";
import { MessageTemplatesSection } from "@/components/app/message-templates-section";
import { SendModeSection } from "@/components/app/send-mode-section";
import { InstallSection } from "@/components/pwa";
import { PasswordInput } from "@/components/ui/password-input";
import Link from "next/link";
import { useWorkspace } from "@/components/app/workspace-provider";
import { RATE_OPTIONS, formatBs } from "@/lib/money";
import { PLAN_LIST } from "@/lib/plans";
import { getSupportWaMeUrl } from "@/lib/support";
import { cn } from "@/lib/utils";

type RateKey = "usd_bcv" | "eur_bcv" | "binance" | "custom";

function PasswordSection() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const currentPassword = String(form.get("currentPassword") ?? "");
    const newPassword = String(form.get("newPassword") ?? "");
    const confirm = String(form.get("confirm") ?? "");

    if (newPassword !== confirm) {
      setMsg({ ok: false, text: "Las contraseñas nuevas no coinciden." });
      setBusy(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setMsg({ ok: false, text: data.error || "No se pudo cambiar la contraseña." });
        return;
      }
      formEl.reset();
      setOpen(false);
      setMsg({ ok: true, text: "Contraseña actualizada." });
    } catch {
      setMsg({ ok: false, text: "Error de red. Inténtalo de nuevo." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-card-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-foreground">
            <KeyRound className="size-[18px]" />
          </span>
          <div>
            <p className="font-display text-lg font-semibold">Contraseña</p>
            <p className="mt-0.5 text-sm text-muted">
              {open ? "Mínimo 8 caracteres, con al menos una letra y un número." : "Cámbiala cuando lo necesites."}
            </p>
          </div>
        </div>
        {!open ? (
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setMsg(null);
            }}
            className="shrink-0 rounded-full border border-card-border px-3 py-1.5 text-sm font-semibold hover:border-accent/40"
          >
            Cambiar
          </button>
        ) : null}
      </div>
      {open ? (
        <form onSubmit={onSubmit} className="mt-4 grid gap-3">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Actual</span>
            <PasswordInput
              name="currentPassword"
              required
              autoComplete="current-password"
              className="w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Nueva</span>
            <PasswordInput
              name="newPassword"
              required
              minLength={8}
              autoComplete="new-password"
              className="w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Repite la nueva</span>
            <PasswordInput
              name="confirm"
              required
              minLength={8}
              autoComplete="new-password"
              className="w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-fg transition hover:brightness-110 disabled:opacity-60"
            >
              {busy ? "Guardando…" : "Guardar"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setMsg(null);
              }}
              className="rounded-full border border-card-border px-4 py-2 text-sm font-semibold hover:border-accent/40"
            >
              Cancelar
            </button>
            {msg && !msg.ok ? <p className="text-sm text-danger">{msg.text}</p> : null}
          </div>
        </form>
      ) : msg?.ok ? (
        <p className="mt-3 text-sm text-foreground">{msg.text}</p>
      ) : null}
    </section>
  );
}

/** Tasa de cambio USD → Bs que se usa en toda la app. */
function RateSection() {
  const { rate, refresh } = useWorkspace();
  const [values, setValues] = useState<Record<RateKey, number | null> | null>(null);
  const [selected, setSelected] = useState<RateKey>(rate.type);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = useCallback(
    (data: { rate: { type: RateKey }; options: Record<RateKey, number | null> }) => {
      setValues(data.options);
      setSelected(data.rate.type);
      setCustom((prev) => prev || (data.options.custom ? String(data.options.custom) : ""));
    },
    [],
  );

  const load = useCallback(async () => {
    const res = await fetch("/api/rate");
    if (res.ok) apply(await res.json());
  }, [apply]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/rate")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && !cancelled) apply(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [apply]);

  async function save(type: RateKey) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/rate", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, customRate: type === "custom" ? custom : undefined }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setMsg({ ok: false, text: data.error || "No se pudo guardar la tasa." });
        return;
      }
      setSelected(type);
      setMsg({ ok: true, text: "Tasa guardada. Se usará en toda la app." });
      await Promise.all([refresh(), load()]);
    } catch {
      setMsg({ ok: false, text: "No hay conexión. Inténtalo de nuevo." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-card-border bg-card p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-foreground">
          <Coins className="size-[18px]" />
        </span>
        <div>
          <p className="font-display text-lg font-semibold">Tasa de cambio</p>
          <p className="mt-0.5 text-sm text-muted">
            Los precios de tus servicios están en dólares. Esta tasa se usa para mostrar y
            avisar el equivalente en bolívares.
          </p>
        </div>
      </div>

      <div role="radiogroup" aria-label="Tipo de tasa" className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3">
        {RATE_OPTIONS.map((opt) => {
          const active = selected === opt.id;
          const value = values?.[opt.id] ?? null;
          return (
            <div
              key={opt.id}
              role="radio"
              aria-checked={active}
              tabIndex={0}
              onClick={() => opt.id !== "custom" && !busy && void save(opt.id)}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && opt.id !== "custom" && !busy) {
                  e.preventDefault();
                  void save(opt.id);
                }
              }}
              className={cn(
                "min-w-0 rounded-2xl border p-3 text-left transition-all duration-200 sm:p-4",
                opt.id !== "custom" && "cursor-pointer",
                (opt.id === "custom" || opt.id === "binance") && "max-sm:col-span-2",
                active
                  ? "border-accent bg-accent-soft shadow-[0_12px_32px_-26px_var(--glow)]"
                  : "border-card-border hover:border-accent/40",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">{opt.label}</p>
                {active ? (
                  <span className="inline-flex size-5 items-center justify-center rounded-full bg-accent text-accent-fg">
                    <Check className="size-3.5" />
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-xs text-muted max-sm:hidden">{opt.hint}</p>
              {opt.id === "custom" ? (
                <div className="mt-3 flex items-center gap-2">
                  <input
                    inputMode="decimal"
                    value={custom}
                    onChange={(e) => setCustom(e.target.value.replace(/[^0-9.,]/g, ""))}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && custom.trim() && !busy) void save("custom");
                    }}
                    enterKeyHint="done"
                    placeholder="Bs por 1 USD"
                    aria-label="Valor de la tasa personalizada"
                    className="min-w-0 flex-1 rounded-xl border border-card-border bg-background px-3 py-2 text-sm outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    disabled={busy || !custom.trim()}
                    onClick={(e) => {
                      e.stopPropagation();
                      void save("custom");
                    }}
                    className="shrink-0 rounded-full bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg transition hover:brightness-110 disabled:opacity-60"
                  >
                    {active ? "Actualizar" : "Usar esta"}
                  </button>
                </div>
              ) : (
                <p className="mt-2 font-display text-base font-semibold sm:mt-3 sm:text-xl">
                  {values === null ? "…" : value ? formatBs(value) : "No disponible"}
                  {value ? <span className="text-xs font-normal text-muted sm:text-sm"> / USD</span> : null}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {rate.value ? (
        <p className="mt-4 text-sm text-muted">
          Tasa activa: <span className="font-medium text-foreground">{rate.label}</span> ·{" "}
          {formatBs(rate.value)} por USD
        </p>
      ) : (
        <p className="mt-4 text-sm text-warning">
          La tasa elegida aún no tiene valor; los montos se mostrarán solo en dólares.
        </p>
      )}
      {msg ? (
        <p className={cn("mt-2 text-sm", msg.ok ? "text-success" : "text-danger")}>{msg.text}</p>
      ) : null}
    </section>
  );
}

export default function CuentaPage() {
  const {
    planId,
    waUsed,
    waLimit,
    waRemaining,
    loading,
    businessName,
    businessEmail,
  } = useWorkspace();
  const [info, setInfo] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
          Cuenta
        </h1>
        <p className="mt-1 text-muted">
          Revisa tu plan y cupo. Los cambios de plan los activa el equipo Salda tras el pago.
        </p>
      </div>

      <InstallSection />

      <SendModeSection />

      <RateSection />

      <MessageTemplatesSection />

      <section className="rounded-2xl border border-card-border bg-card p-5 transition-shadow duration-300 hover:shadow-[0_12px_40px_-28px_rgba(0,0,0,0.45)]">
        <p className="text-xs uppercase tracking-wider text-muted">Cupo este mes</p>
        <p className="mt-2 font-display text-3xl font-semibold text-accent transition-all duration-300">
          {loading ? "…" : `${waUsed} / ${waLimit}`}
        </p>
        <p className="mt-1 text-sm text-muted">
          Quedan {waRemaining} avisos WhatsApp. Al llegar al tope, el envío se bloquea.
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {PLAN_LIST.map((plan) => {
          const active = planId === plan.id;
          return (
            <div
              key={plan.id}
              className={cn(
                "rounded-2xl border p-5 text-left transition-all duration-300 ease-out",
                active
                  ? "scale-[1.01] border-accent bg-accent-soft shadow-[0_16px_40px_-28px_var(--glow)]"
                  : "border-card-border bg-card",
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-accent">{plan.tagline}</p>
                {active ? (
                  <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-fg">
                    Activo
                  </span>
                ) : null}
              </div>
              <p className="mt-2 font-display text-2xl font-semibold">{plan.name}</p>
              <p className="mt-1 font-display text-3xl font-semibold">
                ${plan.price}
                <span className="text-base font-normal text-muted">/mes</span>
              </p>
              <p className="mt-2 text-sm text-muted">{plan.description}</p>
              <ul className="mt-4 space-y-1.5 text-sm text-muted">
                {plan.features.slice(0, 4).map((f) => (
                  <li key={f}>• {f}</li>
                ))}
              </ul>
              {!active ? (
                <a
                  href={getSupportWaMeUrl(
                    `Hola Salda, quiero cambiar al plan ${plan.name}.`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() =>
                    setInfo("Te abrimos WhatsApp para solicitar el cambio de plan.")
                  }
                  className="mt-4 inline-flex rounded-full border border-card-border px-3 py-1.5 text-xs font-medium hover:border-accent/40"
                >
                  Solicitar por WhatsApp
                </a>
              ) : null}
            </div>
          );
        })}
      </div>

      {info ? <p className="text-sm text-muted">{info}</p> : null}

      <section className="rounded-2xl border border-card-border bg-card p-5">
        <p className="text-xs uppercase tracking-wider text-muted">Negocio</p>
        <p className="mt-2 font-display text-xl font-semibold">
          {businessName || "Mi negocio"}
        </p>
        <p className="mt-1 break-all text-sm text-muted">{businessEmail || "—"}</p>
        <button
          type="button"
          onClick={logout}
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-full border border-card-border px-4 text-sm text-muted md:hidden"
        >
          <LogOut className="h-4 w-4" />
          Cerrar sesión
        </button>
      </section>

      <PasswordSection />

      <p className="text-center text-sm text-muted">
        <Link href="/terminos" className="hover:text-foreground">
          Términos y condiciones
        </Link>
        {" · "}
        <Link href="/privacidad" className="hover:text-foreground">
          Privacidad
        </Link>
      </p>
    </div>
  );
}
