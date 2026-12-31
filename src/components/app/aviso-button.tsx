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

export function AvisoButton({ target, waMeUrl }: { target: AvisoTarget; waMeUrl?: string }) {
  const { refresh, waRemaining, waSendMode } = useWorkspace();
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<"idle" | "sent" | "error">("idle");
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
    <div className="flex flex-col items-end gap-1">
      {waSendMode === "manual" ? (
        <ManualSendLink
          href={waMeUrl}
          endpoint="/api/whatsapp/send"
          body={body}
          onError={setError}
        />
      ) : (
        <button
          type="button"
          onClick={handleSend}
          disabled={loading || waRemaining <= 0}
          className={cn(
            "inline-flex items-center justify-center rounded-full px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-60",
            status === "sent" ? "bg-success" : "bg-accent text-accent-fg",
          )}
        >
          {loading
            ? "Enviando…"
            : status === "sent"
              ? "Enviado"
              : waRemaining <= 0
                ? "Sin cupo"
                : "Enviar aviso"}
        </button>
      )}
      {error ? <p className="max-w-[12rem] text-right text-[11px] text-danger">{error}</p> : null}
    </div>
  );
}
