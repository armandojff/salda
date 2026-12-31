"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  KeyRound,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  UserRound,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import { MembershipBanner } from "@/components/app/membership-banner";
import { PageTransition } from "@/components/app/page-transition";
import { QuotaBadge } from "@/components/app/quota-badge";
import { WorkspaceProvider, useWorkspace } from "@/components/app/workspace-provider";
import { InstallBanner } from "@/components/pwa";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

export async function logout() {
  await fetch("/api/auth/logout", { method: "POST" });
  window.location.href = "/login";
}

function AppShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { planId, loading } = useWorkspace();
  const listHref = planId === "streaming" ? "/app/servicios" : "/app/deudores";
  const isActive = (href: string) =>
    href === "/app"
      ? pathname === "/app"
      : pathname.startsWith(href) || (href === listHref && pathname.startsWith("/app/importar"));

  const nav = [
    { href: "/app", label: "Dashboard", icon: LayoutDashboard },
    planId === "streaming"
      ? { href: "/app/servicios", label: "Servicios", icon: KeyRound }
      : { href: "/app/deudores", label: "Deudores", icon: Users },
    { href: "/app/avisos", label: "Avisos", icon: MessageCircle },
    { href: "/app/cuenta", label: "Cuenta", icon: UserRound },
  ];

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto flex min-h-dvh max-w-6xl flex-col md:flex-row">
        <aside className="hidden w-60 shrink-0 border-r border-card-border p-5 md:block">
          <Link
            href="/app"
            className="font-display text-xl font-semibold transition-opacity duration-300 hover:opacity-80"
          >
            Salda<span className="text-danger">.</span>
          </Link>
          <div className="mt-4">
            <QuotaBadge />
          </div>
          <nav className="mt-8 space-y-1">
            {nav.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "group relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition-all duration-300 ease-out",
                    active
                      ? "bg-accent-soft font-medium text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--accent)_22%,transparent)]"
                      : "text-muted hover:translate-x-0.5 hover:bg-card hover:text-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-accent transition-all duration-300",
                      active ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <item.icon
                    className={cn(
                      "h-4 w-4 transition-transform duration-300",
                      active ? "scale-105" : "group-hover:scale-105",
                    )}
                  />
                  <span className={cn(loading && item.href === listHref && "invisible")}>
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>
          <div className="mt-8 flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={logout}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-card-border px-3 text-sm text-muted transition-all duration-300 hover:border-accent/40 hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
              Salir
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-card-border bg-[var(--nav)] px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xl md:hidden">
            <Link href="/app" className="font-display text-lg font-semibold">
              Salda<span className="text-danger">.</span>
            </Link>
            <div className="flex items-center gap-2">
              <QuotaBadge />
              <ThemeToggle />
            </div>
          </header>

          <main className="flex-1 px-4 py-5 sm:px-6 sm:py-6">
            <MembershipBanner />
            {pathname === "/app" ? <InstallBanner /> : null}
            <PageTransition>{children}</PageTransition>
          </main>

          <nav className="sticky bottom-0 z-30 grid grid-cols-4 border-t border-card-border bg-[var(--nav)] pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
            {nav.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex min-h-12 flex-col items-center justify-center gap-1 py-2 text-[11px] transition-all duration-300",
                    active ? "text-accent" : "text-muted",
                  )}
                >
                  <item.icon
                    className={cn(
                      "h-4 w-4 transition-transform duration-300",
                      active && "scale-110",
                    )}
                  />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <WorkspaceProvider>
      <AppShellInner>{children}</AppShellInner>
    </WorkspaceProvider>
  );
}
