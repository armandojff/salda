"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Upload } from "lucide-react";
import { rememberServicesIntent } from "@/lib/services-link";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/components/app/workspace-provider";

function parsePrice(raw: string | undefined) {
  const value = Number((raw ?? "").trim().replace(",", "."));
  if (!Number.isFinite(value) || value <= 0 || value > 100_000) return null;
  return value;
}

function parseMaxSeats(raw: string | undefined) {
  const value = Number((raw ?? "").trim());
  if (!Number.isInteger(value) || value < 1 || value > 50) return null;
  return value;
}

type PreviewRow = {
  line: number;
  ok: boolean;
  error?: string;
  name: string;
  phone: string;
  service: string;
  amount?: number;
  dueDate: string;
  accountEmail?: string;
  pendingAccount?: boolean;
};

type MissingAccount = {
  service: string;
  email: string;
  serviceReady: boolean;
};

type MissingService = {
  name: string;
};

function accountKey(service: string, email: string) {
  return `${service.trim().toLowerCase()}|${email.trim().toLowerCase()}`;
}

export default function ImportarPage() {
  const { planId, loading } = useWorkspace();
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<PreviewRow[] | null>(null);
  const [missingAccounts, setMissingAccounts] = useState<MissingAccount[]>([]);
  const [missingServices, setMissingServices] = useState<MissingService[]>([]);
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const [serviceDrafts, setServiceDrafts] = useState<
    Record<string, { price: string; maxSeats: string }>
  >({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const resultRef = useRef<HTMLDivElement>(null);
  const hasResult = Boolean(rows || error || done);

  // El resultado aparece debajo de las instrucciones: se lleva a la vista.
  useEffect(() => {
    if (!hasResult || busy) return;
    resultRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [hasResult, busy, rows, error, done]);

  const streaming = planId === "streaming";
  const backHref = streaming ? "/app/servicios" : "/app/deudores";
  const ready = useMemo(() => rows?.filter((row) => row.ok).length ?? 0, [rows]);
  const pending = useMemo(
    () => rows?.filter((row) => row.pendingAccount).length ?? 0,
    [rows],
  );
  const bad = useMemo(
    () => rows?.filter((row) => !row.ok && !row.pendingAccount).length ?? 0,
    [rows],
  );

  const setupReady = useMemo(() => {
    if (!streaming) return true;
    const servicesOk = missingServices.every((item) => {
      const draft = serviceDrafts[item.name.trim().toLowerCase()];
      return parsePrice(draft?.price) != null && parseMaxSeats(draft?.maxSeats) != null;
    });
    const accountsOk = missingAccounts.every(
      (item) => (passwords[accountKey(item.service, item.email)] ?? "").trim().length > 0,
    );
    return servicesOk && accountsOk;
  }, [streaming, missingServices, missingAccounts, serviceDrafts, passwords]);

  const canSave = (ready > 0 || pending > 0) && setupReady;

  async function preview(next: File) {
    setBusy(true);
    setError(null);
    setDone(null);
    setFile(next);
    setPasswords({});
    setServiceDrafts({});
    const form = new FormData();
    form.set("file", next);
    try {
      const res = await fetch("/api/import", { method: "POST", body: form });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        rows?: PreviewRow[];
        missingAccounts?: MissingAccount[];
        missingServices?: MissingService[];
      };
      if (!data.ok) {
        setRows(null);
        setMissingAccounts([]);
        setMissingServices([]);
        setError(data.error || "No se pudo leer el archivo.");
        return;
      }
      setRows(data.rows || []);
      setMissingAccounts(data.missingAccounts || []);
      setMissingServices(data.missingServices || []);
    } catch {
      setError("Error de red. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!file || !canSave) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set("file", file);
    if (streaming && (missingAccounts.length || missingServices.length)) {
      form.set(
        "setup",
        JSON.stringify({
          services: missingServices.map((item) => {
            const draft = serviceDrafts[item.name.trim().toLowerCase()];
            return {
              name: item.name,
              price: draft?.price,
              maxSeats: draft?.maxSeats,
            };
          }),
          accounts: missingAccounts.map((item) => ({
            service: item.service,
            email: item.email,
            password: passwords[accountKey(item.service, item.email)] ?? "",
          })),
        }),
      );
    }
    try {
      const res = await fetch("/api/import?commit=1", { method: "POST", body: form });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        saved?: number;
        skipped?: number;
      };
      if (!data.ok) {
        setError(data.error || "No se pudo guardar.");
        return;
      }
      const saved = data.saved ?? 0;
      setDone(
        (saved === 1 ? "Se guardó 1 cliente." : `Se guardaron ${saved} clientes.`) +
          (data.skipped
            ? data.skipped === 1
              ? " 1 fila quedó fuera."
              : ` ${data.skipped} filas quedaron fuera.`
            : ""),
      );
      setRows(null);
      setFile(null);
      setMissingAccounts([]);
      setMissingServices([]);
      setPasswords({});
      setServiceDrafts({});
    } catch {
      setError("Error de red. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="text-sm text-muted">Cargando…</p>;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={backHref}
          className="-ml-1 mb-3 inline-flex items-center gap-1.5 px-1 py-1 text-sm font-medium text-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Volver a {streaming ? "Servicios" : "Deudores"}
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
          Importar lista
        </h1>
        <p className="mt-1 text-muted">
          {streaming
            ? "Sigue estos pasos en orden. Si al subir la lista falta una cuenta, aquí mismo escribes su clave y Salda la crea."
            : "Descarga la plantilla, pasa tus clientes a esas columnas y súbela. Antes de guardar verás qué filas están bien."}
        </p>
      </div>

      {streaming ? (
        <section className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
          <p className="font-medium">1. Crea el servicio</p>
          <p className="text-sm text-muted">
            En Servicios, pestaña Catálogo, indica el nombre, el precio y cuántas
            personas caben por cuenta. Ejemplo: Netflix, 5 dólares, 4 cupos.
          </p>
          <Link
            href="/app/servicios"
            onClick={() => rememberServicesIntent({ tab: "catalog" })}
            className="inline-flex rounded-full border border-card-border px-4 py-2 text-sm font-semibold hover:border-accent/40"
          >
            Ir a Catálogo
          </Link>
        </section>
      ) : null}

      {streaming ? (
        <section className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
          <p className="font-medium">2. Agrega la cuenta</p>
          <p className="text-sm text-muted">
            En Cuentas guarda el correo y la clave de cada cuenta. Si todavía no la
            tienes ahí, puedes escribir la clave más abajo, después de subir la lista.
          </p>
          <Link
            href="/app/servicios"
            className="inline-flex rounded-full border border-card-border px-4 py-2 text-sm font-semibold hover:border-accent/40"
          >
            Ir a Cuentas
          </Link>
        </section>
      ) : null}

      <section className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
        <p className="font-medium">{streaming ? "3. Descarga la plantilla" : "1. Descarga la plantilla"}</p>
        <p className="text-sm text-muted">
          {streaming
            ? "Columnas: servicio, correo_cuenta, nombre, telefono, vencimiento. En el archivo van los clientes, no las claves."
            : "Columnas: nombre, telefono, servicio, monto, vencimiento."}{" "}
          La fecha puede ser 2026-01-15 o 15/01/2026.
        </p>
        <a
          href="/api/import/template"
          className="inline-flex rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-fg"
        >
          Descargar plantilla
        </a>
      </section>

      <section className="space-y-3 rounded-2xl border border-card-border bg-card p-5">
        <p className="font-medium">{streaming ? "4. Sube el archivo" : "2. Sube el archivo"}</p>
        <p className="text-sm text-muted">Acepta .csv o .xlsx. Máximo 400 clientes.</p>
        <div className="flex flex-wrap items-center gap-3">
          <label
            className={cn(
              "inline-flex cursor-pointer items-center gap-2 rounded-full border border-accent/50 px-4 py-2.5 text-sm font-semibold transition focus-within:ring-2 focus-within:ring-accent hover:bg-accent-soft",
              busy && "pointer-events-none opacity-50",
            )}
          >
            <Upload className="h-4 w-4" />
            {busy && !rows ? "Leyendo archivo…" : file ? "Elegir otro archivo" : "Elegir archivo"}
            <input
              type="file"
              accept=".csv,.txt,.xlsx,text/csv,text/comma-separated-values,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={busy}
              onChange={(event) => {
                const next = event.target.files?.[0];
                // Permite volver a elegir el mismo archivo después de corregirlo.
                event.target.value = "";
                if (next) void preview(next);
              }}
              className="sr-only"
            />
          </label>
          {file ? <span className="min-w-0 break-all text-sm text-muted">{file.name}</span> : null}
        </div>
      </section>

      <div ref={resultRef} className={cn("scroll-mt-20 space-y-6", !hasResult && "hidden")}>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {done ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-success/40 bg-success/10 p-4 text-sm">
          <p className="font-medium">{done}</p>
          <Link href={backHref} className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-fg">
            Ver lista
          </Link>
        </div>
      ) : null}
      {rows && streaming && (missingServices.length > 0 || missingAccounts.length > 0) ? (
        <section className="space-y-4 rounded-2xl border border-card-border bg-card p-5">
          <div>
            <p className="font-medium">Completa lo que falta para guardar</p>
            <p className="mt-1 text-sm text-muted">
              Estas cuentas no estaban en Salda. Escribe la clave aquí. No la pongas en
              el archivo.
            </p>
          </div>

          {missingServices.map((item) => {
            const key = item.name.trim().toLowerCase();
            const draft = serviceDrafts[key] ?? { price: "", maxSeats: "" };
            return (
              <div key={key} className="space-y-2 rounded-xl border border-card-border p-4">
                <p className="text-sm font-medium">Servicio nuevo: {item.name}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block space-y-1 text-sm">
                    <span className="text-muted">Precio en dólares</span>
                    <input
                      value={draft.price}
                      onChange={(event) =>
                        setServiceDrafts((current) => ({
                          ...current,
                          [key]: { ...draft, price: event.target.value },
                        }))
                      }
                      inputMode="decimal"
                      className="w-full rounded-xl border border-card-border bg-surface px-3 py-2"
                    />
                  </label>
                  <label className="block space-y-1 text-sm">
                    <span className="text-muted">Cupos por cuenta</span>
                    <input
                      value={draft.maxSeats}
                      onChange={(event) =>
                        setServiceDrafts((current) => ({
                          ...current,
                          [key]: { ...draft, maxSeats: event.target.value },
                        }))
                      }
                      inputMode="numeric"
                      className="w-full rounded-xl border border-card-border bg-surface px-3 py-2"
                    />
                  </label>
                </div>
              </div>
            );
          })}

          {missingAccounts.map((item) => {
            const key = accountKey(item.service, item.email);
            return (
              <label key={key} className="block space-y-1 text-sm">
                <span className="block break-words font-medium">
                  Clave de {item.service} · {item.email}
                </span>
                <input
                  // Texto visible: evita que el teléfono ofrezca generar o guardar una contraseña.
                  type="text"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={passwords[key] ?? ""}
                  onChange={(event) =>
                    setPasswords((current) => ({ ...current, [key]: event.target.value }))
                  }
                  className="w-full rounded-xl border border-card-border bg-surface px-3 py-2"
                />
              </label>
            );
          })}
        </section>
      ) : null}

      {rows ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {ready} {ready === 1 ? "lista" : "listas"} para guardar
              {pending ? ` · ${pending} ${pending === 1 ? "espera" : "esperan"} la clave de la cuenta` : ""}
              {bad ? ` · ${bad} con error` : ""}
            </p>
            <button
              type="button"
              disabled={busy || !canSave}
              onClick={() => void save()}
              className="w-full rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg disabled:opacity-50 sm:w-auto sm:py-2"
            >
              {busy ? "Guardando…" : `Guardar ${ready + pending}`}
            </button>
          </div>
          {!setupReady ? (
            <p className="text-xs text-muted">Completa los datos de arriba para poder guardar.</p>
          ) : null}
          <ul className="divide-y divide-card-border rounded-2xl border border-card-border bg-card sm:hidden">
            {rows.map((row) => (
              <li key={row.line} className="px-4 py-3 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 break-words font-medium">{row.name || "Sin nombre"}</p>
                  <span className="shrink-0 text-xs text-muted">Fila {row.line}</span>
                </div>
                <p className="mt-0.5 break-words text-muted">
                  {row.phone || "—"} · {row.service || "—"} · {row.dueDate || "—"}
                </p>
                {row.accountEmail ? (
                  <p className="break-all text-xs text-muted">{row.accountEmail}</p>
                ) : null}
                <p
                  className={cn(
                    "mt-1 text-xs font-medium",
                    row.ok ? "text-success" : row.pendingAccount ? "text-foreground" : "text-danger",
                  )}
                >
                  {row.ok ? "Lista" : row.error}
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-2xl border border-card-border sm:block">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-surface text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-3 py-2">Fila</th>
                  <th className="px-3 py-2">Nombre</th>
                  <th className="px-3 py-2">Teléfono</th>
                  <th className="px-3 py-2">Servicio</th>
                  <th className="px-3 py-2">Vence</th>
                  <th className="px-3 py-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.line} className="border-t border-card-border">
                    <td className="px-3 py-2 tabular-nums">{row.line}</td>
                    <td className="px-3 py-2">{row.name || "—"}</td>
                    <td className="px-3 py-2 tabular-nums">{row.phone || "—"}</td>
                    <td className="px-3 py-2">
                      {row.service || "—"}
                      {row.accountEmail ? (
                        <span className="block text-xs text-muted">{row.accountEmail}</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 tabular-nums">{row.dueDate || "—"}</td>
                    <td
                      className={`px-3 py-2 ${
                        row.ok ? "text-success" : row.pendingAccount ? "text-foreground" : "text-danger"
                      }`}
                    >
                      {row.ok ? "Lista" : row.error}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      </div>

      <section className="rounded-2xl border border-dashed border-card-border p-5">
        <p className="font-medium">Si tu lista no está en Excel</p>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Si la tienes en un cuaderno, en notas del teléfono o en WhatsApp, pídele a una
          IA que la pase exactamente a las columnas de la plantilla. Revisa el resultado
          y luego súbelo aquí. No pegues claves de cuentas en esa conversación.
        </p>
      </section>

    </div>
  );
}
