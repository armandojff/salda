"use client";

import Link from "next/link";
import { useWorkspace } from "@/components/app/workspace-provider";
import { WA_SEND_MODES } from "@/lib/whatsapp/send-mode";

/** Muestra la forma de envío activa y lleva a Cuenta para cambiarla. */
export function ProviderBadge() {
  const { waSendMode } = useWorkspace();
  const mode = WA_SEND_MODES.find((m) => m.id === waSendMode);

  return (
    <Link
      href="/app/cuenta"
      className="inline-flex items-center rounded-full border border-card-border bg-card px-2.5 py-1 text-[11px] text-muted transition hover:border-accent/40"
    >
      Envío: <span className="ml-1 font-medium text-foreground">{mode?.short}</span>
      <span className="ml-1.5 underline underline-offset-2">Cambiar</span>
    </Link>
  );
}
