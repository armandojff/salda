"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import {
  TEMPLATE_FIELDS,
  TEMPLATE_MAX,
  fillTemplate,
  type MessageTemplates,
  type TemplateKey,
} from "@/lib/message-templates";

const SAMPLE = {
  nombre: "María",
  servicio: "Netflix",
  monto: "$5",
  fecha: "2026-12-30",
  monto_linea: " Monto: $5.",
  correo: "cuenta@correo.com",
  clave: "clave123",
};

export function MessageTemplatesSection() {
  const [keys, setKeys] = useState<TemplateKey[]>([]);
  const [draft, setDraft] = useState<Partial<MessageTemplates>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/templates")
      .then((res) => res.json())
      .then((data: { ok: boolean; keys?: TemplateKey[]; templates?: MessageTemplates }) => {
        if (!data.ok || !data.keys || !data.templates) return;
        setKeys(data.keys);
        setDraft(data.templates);
      })
      .catch(() => undefined);
  }, []);

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const body = Object.fromEntries(keys.map((key) => [key, draft[key] ?? ""]));
      const res = await fetch("/api/templates", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; templates?: MessageTemplates };
      if (!data.ok || !data.templates) {
        setMsg({ ok: false, text: data.error || "No se pudieron guardar los mensajes." });
        return;
      }
      setDraft(data.templates);
      setMsg({ ok: true, text: "Mensajes guardados. Se usarán en los próximos avisos." });
    } catch {
      setMsg({ ok: false, text: "Error de red." });
    } finally {
      setBusy(false);
    }
  }

  if (keys.length === 0) return null;

  return (
    <section className="rounded-2xl border border-card-border bg-card p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft">
          <MessageCircle className="size-[18px]" />
        </span>
        <div>
          <p className="font-display text-lg font-semibold">Mensajes de WhatsApp</p>
          <p className="mt-0.5 text-sm text-muted">
            Escribe el aviso con tu tono. Las palabras entre llaves se reemplazan solas al enviar.
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {keys.map((key) => {
          const field = TEMPLATE_FIELDS[key];
          const value = draft[key] ?? "";
          return (
            <label key={key} className="block space-y-1.5">
              <span className="text-sm font-medium">{field.label}</span>
              <span className="block text-xs text-muted">{field.hint}</span>
              <textarea
                value={value}
                maxLength={TEMPLATE_MAX}
                rows={key === "credentials" ? 7 : 4}
                onChange={(e) => setDraft((prev) => ({ ...prev, [key]: e.target.value }))}
                className="w-full rounded-xl border border-card-border bg-background px-3 py-2.5 text-sm outline-none ring-accent focus:ring-2"
              />
              <span className="block text-xs text-muted">
                Puedes usar: {field.vars.map((v) => `{${v}}`).join(" ")}
              </span>
              <span className="block whitespace-pre-wrap rounded-xl bg-accent-soft px-3 py-2 text-xs text-muted">
                Vista previa: {fillTemplate(value, SAMPLE)}
              </span>
            </label>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void save()}
          className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-fg disabled:opacity-60"
        >
          {busy ? "Guardando…" : "Guardar mensajes"}
        </button>
        {msg ? (
          <p className={msg.ok ? "text-sm text-foreground" : "text-sm text-danger"}>{msg.text}</p>
        ) : null}
      </div>
    </section>
  );
}
