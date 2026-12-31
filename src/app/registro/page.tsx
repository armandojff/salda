"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useMemo, useState } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { PasswordInput } from "@/components/ui/password-input";
import { PLAN_LIST, TRIAL_DAYS, getPlan, isPlanId, type PlanId } from "@/lib/plans";
import { cn } from "@/lib/utils";

function RegistroForm() {
  const router = useRouter();
  const search = useSearchParams();
  const initial = search.get("plan");
  const [planId, setPlanId] = useState<PlanId>(
    initial && isPlanId(initial) ? initial : "simple",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const plan = useMemo(() => getPlan(planId), [planId]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(e.currentTarget);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("business"),
          email: form.get("email"),
          password: form.get("password"),
          planId,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error || "No se pudo crear la cuenta.");
        return;
      }
      router.push("/app");
      router.refresh();
    } catch {
      setError("No hay conexión. Revisa tu internet e inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Prueba 1 mes gratis"
      subtitle={`Entras de inmediato, sin tarjeta. Al terminar los ${TRIAL_DAYS} días sigues con ${plan.name} a $${plan.price}/mes si te sirve.`}
      footer={
        <>
          ¿Ya tienes cuenta?{" "}
          <Link href="/login" className="font-medium text-accent hover:underline">
            Inicia sesión
          </Link>
          <span className="mt-2 block text-xs">
            <Link href="/terminos" className="hover:text-foreground">
              Términos y condiciones
            </Link>
            {" · "}
            <Link href="/privacidad" className="hover:text-foreground">
              Privacidad
            </Link>
          </span>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-2">
          <span className="text-sm font-medium">Elige tu plan</span>
          <div className="grid grid-cols-2 gap-2">
            {PLAN_LIST.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlanId(p.id)}
                aria-pressed={planId === p.id}
                className={cn(
                  "rounded-xl border px-3 py-3 text-left transition",
                  planId === p.id
                    ? "border-accent bg-accent-soft"
                    : "border-card-border bg-background",
                )}
              >
                <p className="text-sm font-semibold">{p.name}</p>
                <p className="text-xs text-muted">{p.tagline}</p>
                <p className="mt-0.5 text-xs text-muted">
                  ${p.price}/mes · {p.waLimit} avisos
                </p>
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Nombre del negocio</span>
          <input
            type="text"
            name="business"
            required
            autoComplete="organization"
            placeholder="Mi negocio"
            className="w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm outline-none ring-accent focus:ring-2"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Email</span>
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="tu@negocio.com"
            className="w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm outline-none ring-accent focus:ring-2"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Contraseña</span>
          <PasswordInput
            name="password"
            required
            minLength={8}
            autoComplete="new-password"
            placeholder="••••••••"
            className="w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm outline-none ring-accent focus:ring-2"
          />
          <span className="block text-xs text-muted">
            Mínimo 8 caracteres, con al menos una letra y un número.
          </span>
        </label>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <label className="flex items-start gap-2 text-xs leading-relaxed text-muted">
          <input
            type="checkbox"
            name="acepta"
            required
            className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]"
          />
          <span>
            Acepto los{" "}
            <Link href="/terminos" target="_blank" className="font-medium text-accent underline underline-offset-2">
              términos y condiciones
            </Link>{" "}
            y la{" "}
            <Link href="/privacidad" target="_blank" className="font-medium text-accent underline underline-offset-2">
              política de privacidad
            </Link>
            .
          </span>
        </label>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-full bg-accent py-3 text-sm font-semibold text-accent-fg transition hover:brightness-110 disabled:opacity-60"
        >
          {loading ? "Creando tu cuenta…" : `Empezar gratis con ${plan.name}`}
        </button>
        <p className="text-center text-xs text-muted">
          Incluye {plan.waLimit} avisos WhatsApp al mes. No cobramos nada durante la prueba.
        </p>
      </form>
    </AuthShell>
  );
}

export default function RegistroPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted">Cargando…</div>}>
      <RegistroForm />
    </Suspense>
  );
}
