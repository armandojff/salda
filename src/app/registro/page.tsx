"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useMemo, useState } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { PLAN_LIST, getPlan, isPlanId, type PlanId } from "@/lib/plans";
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
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        pending?: boolean;
        supportUrl?: string;
        business?: { name?: string; email?: string };
      };
      if (!data.ok) {
        setError(data.error || "No se pudo crear la cuenta.");
        return;
      }
      const params = new URLSearchParams();
      if (data.business?.name) params.set("name", data.business.name);
      if (data.business?.email) params.set("email", data.business.email);
      if (data.supportUrl) params.set("wa", data.supportUrl);
      router.push(`/registro/pendiente?${params.toString()}`);
    } catch {
      setError("Error de red o base de datos.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Crear cuenta"
      subtitle={`Elige el plan ${plan.name} ($${plan.price}/mes). Tras registrarte activamos tu acceso cuando confirmemos el pago por WhatsApp.`}
      footer={
        <>
          ¿Ya tienes cuenta?{" "}
          <Link href="/login" className="font-medium text-accent hover:underline">
            Inicia sesión
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-2">
          <span className="text-sm font-medium">Elige tu plan</span>
          <div className="grid gap-2 sm:grid-cols-2">
            {PLAN_LIST.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlanId(p.id)}
                className={cn(
                  "rounded-xl border px-3 py-3 text-left transition",
                  planId === p.id
                    ? "border-accent bg-accent-soft"
                    : "border-card-border bg-background",
                )}
              >
                <p className="text-sm font-semibold">{p.name}</p>
                <p className="text-xs text-muted">
                  ${p.price}/mes · {p.waLimit} WA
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
            placeholder="tu@negocio.com"
            className="w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm outline-none ring-accent focus:ring-2"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Contraseña</span>
          <input
            type="password"
            name="password"
            required
            minLength={8}
            placeholder="Mín. 8 caracteres, letra y número"
            className="w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm outline-none ring-accent focus:ring-2"
          />
        </label>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-full bg-accent py-3 text-sm font-semibold text-accent-fg transition hover:brightness-110 disabled:opacity-60"
        >
          {loading ? "Registrando…" : `Solicitar ${plan.name}`}
        </button>
        <p className="text-center text-xs text-muted">
          Incluye {plan.waLimit} avisos WhatsApp al mes. La cuenta queda pendiente hasta la
          activación manual.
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
