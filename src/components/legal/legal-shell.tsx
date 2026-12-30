import Link from "next/link";
import type { ReactNode } from "react";
import { StandaloneBack } from "@/components/pwa";
import { ThemeToggle } from "@/components/theme-toggle";

export function LegalShell({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-mesh" />
      <div className="relative mx-auto max-w-3xl px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] sm:px-6 sm:py-12">
        <StandaloneBack />
        <div className="mb-8 flex items-center justify-between">
          <Link href="/" className="font-display text-xl font-semibold">
            Salda<span className="text-danger">.</span>
          </Link>
          <ThemeToggle />
        </div>

        <article className="rounded-[1.75rem] border border-card-border bg-card p-6 sm:p-10">
          <p className="text-xs uppercase tracking-wider text-muted">Actualizado el {updated}</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">{title}</h1>
          <div className="legal-copy mt-6 space-y-6 text-sm leading-relaxed text-muted [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground [&_strong]:font-semibold [&_strong]:text-foreground [&_a]:font-medium [&_a]:text-accent [&_a]:hover:underline [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
            {children}
          </div>
        </article>

        <p className="mt-6 text-center text-sm text-muted">
          <Link href="/terminos" className="hover:text-foreground">
            Términos y condiciones
          </Link>
          {" · "}
          <Link href="/privacidad" className="hover:text-foreground">
            Privacidad
          </Link>
          {" · "}
          <Link href="/" className="hover:text-foreground">
            Inicio
          </Link>
        </p>
      </div>
    </div>
  );
}
