"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const links = [
  { href: "#problema", label: "Problema" },
  { href: "#como", label: "Cómo funciona" },
  { href: "#producto", label: "Producto" },
  { href: "#precio", label: "Precio" },
];

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-all duration-300",
        scrolled
          ? "border-b border-card-border bg-[var(--nav)] backdrop-blur-xl"
          : "bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="font-display text-xl font-semibold tracking-tight">
          Salda
          <span className="text-danger">.</span>
        </Link>

        <nav className="hidden items-center gap-7 text-sm text-muted md:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="transition hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-3">
          <ThemeToggle />
          <Link
            href="/login"
            className="inline-flex whitespace-nowrap rounded-full px-2 py-2 text-sm font-medium text-foreground transition hover:text-foreground sm:px-3 sm:font-normal sm:text-muted"
          >
            <span className="sm:hidden">Entrar</span>
            <span className="max-sm:hidden">Iniciar sesión</span>
          </Link>
          <Link
            href="/registro"
            className="inline-flex items-center whitespace-nowrap rounded-full bg-accent px-3.5 py-2 sm:px-4 text-sm font-semibold text-accent-fg transition hover:brightness-110"
          >
            Prueba gratis
          </Link>
        </div>
      </div>
    </header>
  );
}
