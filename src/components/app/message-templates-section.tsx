"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DEFAULT_TEMPLATES,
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

const VAR_LABELS: Record<string, string> = {
  nombre: "Nombre",
  servicio: "Servicio",
  monto: "Monto",
  monto_linea: "Monto",
  fecha: "Fecha",
  correo: "Correo",
  clave: "Clave",
};

export function MessageTemplatesSection() {
  const [keys, setKeys] = useState<TemplateKey[]>([]);
  const [draft, setDraft] = useState<Partial<MessageTemplates>>({});
  const [saved, setSaved] = useState<Partial<MessageTemplates>>({});
  const [openKey, setOpenKey] = useState<TemplateKey | null>(null);
  const areas = useRef<Partial<Record<TemplateKey, HTMLTextAreaElement | null>>>({});
  const touched = useRef<TemplateKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/templates")
      .then((res) => res.json())
      .then((data: { ok: boolean; keys?: TemplateKey[]; templates?: MessageTemplates }) => {
        if (!data.ok || !data.keys || !data.templates) return;
        setKeys(data.keys);
        setDraft(data.templates);
        setSaved(data.templates);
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
      setSaved(data.templates);
      setMsg({ ok: true, text: "Mensajes guardados. Se usarán en los próximos avisos." });
    } catch {
      setMsg({ ok: false, text: "Error de red." });
    } finally {
      setBusy(false);
    }
  }

  function change(key: TemplateKey, value: string) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setMsg(null);
  }

  /** Inserta una variable donde está el cursor, sin tener que escribir las llaves. */
  function insert(key: TemplateKey, name: string) {
    const area = areas.current[key];
    const value = draft[key] ?? "";
    // Sin cursor puesto, la variable va al final.
    const placed = area && touched.current === key;
    const start = placed ? area.selectionStart : value.length;
    const end = placed ? area.selectionEnd : value.length;
    const gap = !placed && value && !/\s$/.test(value) && name !== "monto_linea" ? " " : "";
    const token = `${gap}{${name}}`;
    if (value.length + token.length > TEMPLATE_MAX) return;
    change(key, value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      area?.focus({ preventScroll: true });
      area?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  if (keys.length === 0) return null;
  const dirty = keys.some((key) => (draft[key] ?? "").trim() !== (saved[key] ?? "").trim());

  return (
    <section className="rounded-2xl border border-card-border bg-card p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft">
          <MessageCircle className="size-[18px]" />
        </span>
        <div>
          <p className="font-display text-lg font-semibold">Mensajes de WhatsApp</p>
          <p className="mt-0.5 text-sm text-muted">
            Escribe cada aviso con tu tono. Toca uno para editarlo.
          </p>
        </div>
      </div>

      <div className="mt-4 divide-y divide-card-border overflow-hidden rounded-xl border border-card-border">
        {keys.map((key) => {
          const field = TEMPLATE_FIELDS[key];
          const value = draft[key] ?? "";
          const open = openKey === key;
          return (
            <div key={key}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => {
                  touched.current = null;
                  setOpenKey(open ? null : key);
                }}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-accent-soft"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{field.label}</span>
                  <span className={cn("mt-0.5 block text-xs text-muted", !open && "truncate")}>
                    {open ? field.hint : fillTemplate(value, SAMPLE)}
                  </span>
                </span>
                <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted transition", open && "rotate-180")} />
              </button>
              {open ? (
                <div className="space-y-2.5 px-4 pb-4">
                  <textarea
                    ref={(el) => {
                      areas.current[key] = el;
                    }}
                    aria-label={field.label}
                    onFocus={() => {
                      touched.current = key;
                    }}
                    value={value}
                    maxLength={TEMPLATE_MAX}
                    rows={key === "credentials" ? 9 : 5}
                    onChange={(e) => change(key, e.target.value)}
                    className="block w-full rounded-xl border border-card-border bg-background px-3 py-2.5 text-sm outline-none ring-accent focus:ring-2"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-muted">Insertar:</span>
                    {field.vars.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => insert(key, v)}
                        className="rounded-full border border-card-border px-2.5 py-1.5 text-xs font-medium transition hover:border-accent/50 sm:py-1"
                      >
                        {VAR_LABELS[v] ?? v}
                      </button>
                    ))}
                  </div>
                  <p className="whitespace-pre-wrap break-words rounded-xl bg-accent-soft px-3 py-2 text-xs text-muted">
                    <span className="font-semibold text-foreground">Vista previa: </span>
                    {fillTemplate(value, SAMPLE)}
                  </p>
                  {value !== DEFAULT_TEMPLATES[key] ? (
                    <button
                      type="button"
                      onClick={() => change(key, DEFAULT_TEMPLATES[key])}
                      className="py-1 text-xs font-medium text-muted underline underline-offset-2 hover:text-foreground"
                    >
                      Volver al mensaje original
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className={cn("mt-4 flex flex-wrap items-center gap-3", !dirty && !msg && "hidden")}>
        <button
          type="button"
          disabled={busy || !dirty}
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
