"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Check, ExternalLink } from "lucide-react";
import { useWorkspace } from "@/components/app/workspace-provider";
import { cn } from "@/lib/utils";

type Result = { ok: boolean; error?: string };

/**
 * Enlace que abre el WhatsApp del comercio con el mensaje listo y registra el aviso.
 * Es un enlace real para que el teléfono lo abra en el mismo toque.
 * Volver a abrirlo no gasta otro aviso.
 */
export function ManualSendLink({
  href,
  endpoint,
  body,
  sent = false,
  onSent,
  onError,
  compact = false,
}: {
  href: string | undefined;
  endpoint: string;
  body: Record<string, string>;
  sent?: boolean;
  onSent?: () => void;
  onError?: (message: string | null) => void;
  compact?: boolean;
}) {
  const { refresh, waRemaining } = useWorkspace();
  const [opened, setOpened] = useState(false);
  const recorded = useRef(false);
  const done = sent || opened;

  async function record() {
    if (sent || recorded.current) return;
    recorded.current = true;
    setOpened(true);
    onError?.(null);
    let error: string | null = null;
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, sendMode: "manual" }),
        // Sigue aunque el teléfono pase a WhatsApp.
        keepalive: true,
      });
      const data = (await res.json()) as Result;
      if (!data.ok) error = data.error || "No se pudo registrar el aviso.";
    } catch {
      error = "Error de red al registrar el aviso.";
    }
    if (error) {
      recorded.current = false;
      setOpened(false);
      onError?.(error);
    } else {
      onSent?.();
    }
    await refresh();
  }

  const base = cn(
    "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition hover:brightness-110",
    compact ? "px-3 py-2 sm:py-1.5" : "px-3.5 py-2.5 sm:py-2",
    done ? "bg-success/15 text-success" : "bg-[#25D366] text-white",
  );

  if (!href || (!done && waRemaining <= 0)) {
    return (
      <button
        type="button"
        disabled
        className={cn(base, "opacity-60")}
      >
        {done ? (
          <>
            <Check className="h-3.5 w-3.5" /> Enviado
          </>
        ) : waRemaining <= 0 ? (
          "Sin cupo"
        ) : (
          "Abrir WhatsApp"
        )}
      </button>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={done ? "Enviado. Toca para abrir de nuevo en WhatsApp" : undefined}
      aria-label={done ? "Enviado. Abrir de nuevo en WhatsApp" : undefined}
      onClick={() => void record()}
      onAuxClick={(e: MouseEvent) => {
        if (e.button === 1) void record();
      }}
      className={base}
    >
      {done ? (
        <>
          <Check className="h-3.5 w-3.5" /> {compact ? "Reabrir" : "Enviado · Abrir de nuevo"}
        </>
      ) : (
        <>
          <ExternalLink className="h-3.5 w-3.5" /> Abrir WhatsApp
        </>
      )}
    </a>
  );
}

/** Carga los enlaces preparados en el servidor. */
export function useManualLinks(url: string | null) {
  const { refresh } = useWorkspace();
  const [state, setState] = useState<{
    url: string;
    links: Record<string, string>;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    fetch(url, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as Result & { links?: Record<string, string> };
        if (cancelled) return;
        if (!data.ok) {
          setState({ url, links: {}, error: data.error || "No se pudieron preparar los mensajes." });
          if (res.status === 409) void refresh();
          return;
        }
        setState({ url, links: data.links ?? {}, error: null });
      })
      .catch(() => {
        if (!cancelled) setState({ url, links: {}, error: "Error de red al preparar los mensajes." });
      });
    return () => {
      cancelled = true;
    };
  }, [url, refresh]);

  const current = state && state.url === url ? state : null;
  return {
    links: current?.links ?? {},
    error: current?.error ?? null,
    loading: Boolean(url) && !current,
  };
}

/** Lista para enviar la clave a cada persona desde el WhatsApp del comercio. */
export function ManualCredentialsList({
  accountId,
  members,
  sentIds,
  onSent,
}: {
  accountId: string;
  members: { id: string; name: string; phone?: string }[];
  sentIds: string[];
  onSent: (memberId: string) => void;
}) {
  const endpoint = `/api/accounts/${accountId}/send-credentials`;
  const { links, error: loadError, loading } = useManualLinks(endpoint);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-3">
      <ul className="max-h-72 divide-y divide-card-border overflow-y-auto rounded-xl border border-card-border">
        {members.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium tabular-nums">{m.phone || m.name}</p>
              {m.phone ? <p className="truncate text-xs text-muted">{m.name}</p> : null}
            </div>
            <ManualSendLink
              href={links[m.id]}
              endpoint={endpoint}
              body={{ memberId: m.id }}
              sent={sentIds.includes(m.id)}
              onSent={() => onSent(m.id)}
              onError={setError}
              compact
            />
          </li>
        ))}
      </ul>
      {loading ? <p className="text-xs text-muted">Preparando mensajes…</p> : null}
      {loadError || error ? <p className="text-sm text-danger">{loadError || error}</p> : null}
    </div>
  );
}
