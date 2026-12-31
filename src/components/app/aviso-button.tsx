"use client";

import { useState } from "react";
import { ManualSendLink } from "@/components/app/manual-send";
import { useWorkspace } from "@/components/app/workspace-provider";
import { cn } from "@/lib/utils";

type SendResponse = {
  ok: boolean;
  mode?: "automatic" | "manual";
  mocked?: boolean;
  waMeUrl?: string;
  messageId?: string;
  error?: string;
  activeProvider?: string;
  sentCount?: number;
};

type AvisoTarget =
  | { kind: "debtor"; id: string }
  | { kind: "member"; id: string };

export function AvisoButton({
  target,
  waMeUrl,
  sentToday = false,
}: {
  target: AvisoTarget;
  waMeUrl?: string;
  /** Ya se le avisó hoy: evita repetir el aviso por error al volver a la pantalla. */
  sentToday?: boolean;
}) {
  const { refresh, waRemaining, waSendMode } = useWorkspace();
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<"idle" | "sent" | "error">(sentToday ? "sent" : "idle");
  const [error, setError] = useState<string | null>(null);

  const body: Record<string, string> =
    target.kind === "debtor"
      ? { debtorId: target.id, type: "payment" }
      : { memberId: target.id, type: "payment" };

  async function handleSend() {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, sendMode: "automatic" }),
      });

      const data = (await response.json()) as SendResponse;
      await refresh();

      if (!data.ok) {
        setStatus("error");
        setError(data.error || "No se pudo enviar.");
        return;
      }

      setStatus("sent");
    } catch {
      setStatus("error");
      setError("Error de red al enviar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex shrink-0 flex-col items-stretch gap-1 sm:items-end">
      {waSendMode === "manual" ? (
        <ManualSendLink
          href={waMeUrl}
          endpoint="/api/whatsapp/send"
          body={body}
          sent={sentToday}
          onError={setError}
        />
      ) : (
        <button
          type="button"
          onClick={handleSend}
          disabled={loading || status === "sent" || waRemaining <= 0}
          className={cn(
            "inline-flex items-center justify-center rounded-full px-3.5 py-2.5 text-xs font-semibold transition hover:brightness-110 sm:py-2",
            status === "sent"
              ? "cursor-default! bg-success/15 text-success"
              : "bg-accent text-accent-fg disabled:opacity-60",
          )}
        >
          {loading
            ? "Enviando…"
            : status === "sent"
              ? "Enviado hoy"
              : waRemaining <= 0
                ? "Sin cupo"
                : "Enviar aviso"}
        </button>
      )}
      {error ? <p className="text-xs text-danger sm:max-w-[12rem] sm:text-right sm:text-[11px]">{error}</p> : null}
    </div>
  );
}
