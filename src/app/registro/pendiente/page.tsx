"use client";

import Link from "next/link";
import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { getSupportWaMeUrl } from "@/lib/support";

function PendienteContent() {
  const search = useSearchParams();
  const name = search.get("name") || "tu negocio";
  const email = search.get("email") || "";
  const supportUrl = useMemo(() => {
    const fromQuery = search.get("wa");
    if (fromQuery) return fromQuery;
    return getSupportWaMeUrl(
      `Hola Salda, me registré como ${name}${email ? ` (${email})` : ""}. Quiero activar mi cuenta.`,
    );
  }, [search, name, email]);

  return (
    <AuthShell
      title="Registro recibido"
      subtitle="Tu cuenta quedó pendiente de activación. Tras el pago por transferencia, te habilitamos el acceso."
      footer={
        <>
          ¿Ya te activaron?{" "}
          <Link href="/login" className="font-medium text-accent hover:underline">
            Inicia sesión
          </Link>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <p className="text-muted">
          Negocio: <span className="font-medium text-foreground">{name}</span>
          {email ? (
            <>
              <br />
              Email: <span className="font-medium text-foreground">{email}</span>
            </>
          ) : null}
        </p>
        <ol className="list-decimal space-y-2 pl-4 text-muted">
          <li>Escríbenos por WhatsApp y te pasamos los datos de pago.</li>
          <li>Cuando confirmemos el pago, activamos tu membresía.</li>
          <li>Entras con el email y la clave que elegiste al registrarte.</li>
        </ol>
        <a
          href={supportUrl}
          target="_blank"
          rel="noreferrer"
          className="flex w-full items-center justify-center rounded-full bg-accent py-3 text-sm font-semibold text-accent-fg transition hover:brightness-110"
        >
          Abrir WhatsApp
        </a>
      </div>
    </AuthShell>
  );
}

export default function RegistroPendientePage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted">Cargando…</div>}>
      <PendienteContent />
    </Suspense>
  );
}
