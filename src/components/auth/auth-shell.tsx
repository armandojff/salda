import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="relative min-h-dvh bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-mesh" />
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))]">
        <div className="mb-8 flex items-center justify-between">
          <Link href="/" className="font-display text-xl font-semibold">
            Salda<span className="text-danger">.</span>
          </Link>
          <ThemeToggle />
        </div>

        <div className="rounded-[1.75rem] border border-card-border bg-card p-6 shadow-[0_24px_60px_-40px_rgba(0,0,0,0.5)] sm:p-8">
          <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-2 text-sm text-muted">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>

        <p className="mt-6 text-center text-sm text-muted">{footer}</p>
      </div>
    </div>
  );
}
