"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { PasswordInput } from "@/components/ui/password-input";

function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const resetOk = search.get("reset") === "1";
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supportUrl, setSupportUrl] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSupportUrl(null);
    const form = new FormData(e.currentTarget);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        code?: string;
        supportUrl?: string;
      };
      if (!data.ok) {
        setError(data.error || "No se pudo entrar.");
        setSupportUrl(data.supportUrl || null);
        return;
      }
      router.push("/app");
    } catch {
      setError("No hay conexión. Revisa tu internet e inténtalo de nuevo.");
      setSupportUrl(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Iniciar sesión"
      subtitle="Entra a tu panel de cobros."
      footer={
        <>
          ¿No tienes cuenta?{" "}
          <Link href="/registro" className="font-medium text-accent hover:underline">
            Regístrate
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
          <span className="flex items-center justify-between gap-3 text-sm font-medium">
            Contraseña
            <Link href="/recuperar" className="font-medium text-accent hover:underline">
              ¿Olvidaste tu contraseña?
            </Link>
          </span>
          <PasswordInput
            name="password"
            required
            autoComplete="current-password"
            placeholder="••••••••"
            className="w-full rounded-xl border border-card-border bg-background px-3.5 py-2.5 text-sm outline-none ring-accent focus:ring-2"
          />
        </label>
        {resetOk ? (
          <p className="text-sm text-foreground">Contraseña actualizada. Ya puedes entrar.</p>
        ) : null}
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        {supportUrl ? (
          <a
            href={supportUrl}
            target="_blank"
            rel="noreferrer"
            className="block text-center text-sm font-medium text-accent hover:underline"
          >
            Escribir por WhatsApp
          </a>
        ) : null}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-full bg-accent py-3 text-sm font-semibold text-accent-fg transition hover:brightness-110 disabled:opacity-60"
        >
          {loading ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted">Cargando…</div>}>
      <LoginForm />
    </Suspense>
  );
}
