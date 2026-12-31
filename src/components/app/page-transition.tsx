"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Entrada suave de cada página. Solo anima la entrada: esperar una salida
 * montaba la página nueva dos veces y repetía sus consultas.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="animate-page h-full">
      {children}
    </div>
  );
}
