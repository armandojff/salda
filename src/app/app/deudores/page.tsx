"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useWorkspace } from "@/components/app/workspace-provider";
import { DatePicker, addMonthsIso, formatDate, todayIso } from "@/components/ui/date-picker";
import { Modal, ModalActions, ModalError } from "@/components/ui/modal";
import { PhoneField } from "@/components/ui/phone-field";
import { statusClass, statusLabel, type DebtorStatus } from "@/lib/demo-data";
import { formatUsd } from "@/lib/money";
import { validatePhone } from "@/lib/phone";

type DebtorRow = {
  id: string;
  name: string;
  phone: string;
  service: string;
  amount: number;
  dueDate: string;
  status: DebtorStatus;
};

type Action = { kind: "edit" | "pay" | "delete"; debtor: DebtorRow } | { kind: "create" };

const NET_ERROR = "No hay conexión. Revisa tu internet e inténtalo de nuevo.";
const inputClass =
  "w-full rounded-xl border border-card-border bg-background px-3 py-2.5 text-sm outline-none ring-accent focus:ring-2";
const cancelBtn =
  "flex-1 rounded-full border border-card-border bg-background py-2.5 text-sm transition hover:border-accent/40 disabled:opacity-60";
const saveBtn =
  "flex-1 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-fg transition hover:brightness-110 disabled:opacity-60";
const iconBtn =
  "grid h-9 w-9 shrink-0 place-items-center rounded-lg border transition";

async function fetchDebtors() {
  const res = await fetch("/api/debtors");
  const data = (await res.json()) as { ok: boolean; debtors?: DebtorRow[]; error?: string };
  if (!data.ok) throw new Error(data.error || "No se pudieron cargar los clientes.");
  return data.debtors || [];
}

export default function DeudoresPage() {
  const { planId, loading: wsLoading } = useWorkspace();
  const router = useRouter();
  const [debtors, setDebtors] = useState<DebtorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [phoneOk, setPhoneOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function load() {
    try {
      setDebtors(await fetchDebtors());
      setError(null);
    } catch {
      setError("No se pudieron cargar los clientes.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (wsLoading) return;
    if (planId === "streaming") {
      router.replace("/app/servicios");
      return;
    }
    let cancelled = false;
    fetchDebtors()
      .then(
        (list) => {
          if (cancelled) return;
          setDebtors(list);
          setError(null);
        },
        () => {
          if (!cancelled) setError("No se pudieron cargar los clientes.");
        },
      )
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [wsLoading, planId, router]);

  function open(next: Action) {
    setFormError(null);
    setNotice(null);
    setPhoneOk(next.kind === "edit" && validatePhone(next.debtor.phone).ok);
    setAction(next);
  }

  function close() {
    if (!busy) setAction(null);
  }

  async function run(url: string, method: string, body: object | undefined, done: string) {
    if (busy) return;
    setBusy(true);
    setFormError(null);
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = (await res.json().catch(() => ({ ok: false }))) as {
        ok: boolean;
        error?: string;
      };
      if (!data.ok) {
        setFormError(data.error || "No se pudo completar. Inténtalo de nuevo.");
        return;
      }
      await load();
      setAction(null);
      setNotice(done);
    } catch {
      setFormError(NET_ERROR);
    } finally {
      setBusy(false);
    }
  }

  function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") || "").trim();
    const amount = Number(String(form.get("amount") || "").replace(",", "."));
    const dueDate = String(form.get("dueDate") || "");
    const phoneCheck = validatePhone(String(form.get("phone") || ""));
    if (!name) return setFormError("Escribe el nombre del cliente.");
    if (!phoneCheck.ok) return setFormError(phoneCheck.error);
    if (!Number.isFinite(amount) || amount <= 0) return setFormError("Escribe un monto mayor que 0.");
    if (!dueDate) return setFormError("Elige la fecha de vencimiento en el calendario.");
    const body = {
      name,
      phone: phoneCheck.phone,
      service: String(form.get("service") || ""),
      amount,
      dueDate,
    };
    if (action?.kind === "edit") {
      void run(`/api/debtors/${action.debtor.id}`, "PATCH", body, "Cambios guardados.");
    } else {
      void run("/api/debtors", "POST", body, `Agregaste a ${name}.`);
    }
  }

  if (wsLoading || planId === "streaming") {
    return <p className="text-sm text-muted">Cargando…</p>;
  }

  const editing = action?.kind === "edit" ? action.debtor : null;
  const target = action && action.kind !== "create" ? action.debtor : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            Deudores
          </h1>
          <p className="mt-1 text-muted">Tus clientes, cuánto pagan y cuándo les toca.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/app/importar"
            className="inline-flex items-center justify-center rounded-full border border-card-border px-4 py-2.5 text-sm font-semibold hover:border-accent/40"
          >
            Importar lista
          </Link>
          <button
            type="button"
            onClick={() => open({ kind: "create" })}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg"
          >
            <Plus className="h-4 w-4" /> Agregar cliente
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}{" "}
          <button type="button" className="underline" onClick={() => void load()}>
            Reintentar
          </button>
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-card-border bg-card">
        {loading ? (
          <p className="p-4 text-sm text-muted">Cargando deudores…</p>
        ) : debtors.length === 0 ? (
          <p className="p-4 text-sm text-muted">
            {error ? "Sin datos por ahora." : "Aún no hay clientes. Agrega el primero."}
          </p>
        ) : (
          <ul className="divide-y divide-card-border">
            {debtors.map((d) => (
              <li
                key={d.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="break-words font-medium">{d.name}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusClass[d.status]}`}
                    >
                      {statusLabel[d.status]}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted">
                    {d.service} · {formatUsd(d.amount)} · vence {formatDate(d.dueDate)}
                  </p>
                  <p className="text-sm tabular-nums text-muted">{d.phone}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => open({ kind: "pay", debtor: d })}
                    className="h-9 flex-1 rounded-full border border-card-border px-4 text-xs font-semibold transition hover:border-accent/40 sm:flex-none"
                  >
                    Marcar pagado
                  </button>
                  <button
                    type="button"
                    onClick={() => open({ kind: "edit", debtor: d })}
                    title="Editar"
                    aria-label={`Editar a ${d.name}`}
                    className={`${iconBtn} border-card-border text-muted hover:border-accent/40 hover:text-foreground`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => open({ kind: "delete", debtor: d })}
                    title="Eliminar"
                    aria-label={`Eliminar a ${d.name}`}
                    className={`${iconBtn} border-danger/30 text-danger hover:bg-danger/10`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        open={action?.kind === "create" || Boolean(editing)}
        onClose={close}
        title={editing ? "Editar cliente" : "Agregar cliente"}
      >
        <form key={editing?.id ?? "new"} onSubmit={onSave} className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Nombre</span>
            <input
              name="name"
              required
              autoComplete="off"
              autoCapitalize="words"
              defaultValue={editing?.name}
              placeholder="Ej. María Pérez"
              className={inputClass}
            />
          </label>
          <PhoneField
            label="Teléfono"
            defaultValue={editing?.phone}
            onValidityChange={setPhoneOk}
          />
          <div className="grid grid-cols-2 gap-3">
            <label className="block min-w-0 space-y-1.5">
              <span className="text-sm font-medium">Servicio</span>
              <input
                name="service"
                autoComplete="off"
                defaultValue={editing?.service}
                placeholder="Opcional"
                className={inputClass}
              />
            </label>
            <label className="block min-w-0 space-y-1.5">
              <span className="text-sm font-medium">Monto (USD)</span>
              <input
                name="amount"
                required
                inputMode="decimal"
                autoComplete="off"
                defaultValue={editing ? String(editing.amount) : ""}
                onChange={(e) => {
                  e.currentTarget.value = e.currentTarget.value.replace(/[^0-9.,]/g, "");
                }}
                placeholder="20"
                className={inputClass}
              />
            </label>
          </div>
          <DatePicker
            name="dueDate"
            label="Fecha de vencimiento"
            defaultValue={editing?.dueDate ?? todayIso()}
          />
          {formError ? <ModalError>{formError}</ModalError> : null}
          <ModalActions>
            <button type="button" onClick={close} disabled={busy} className={cancelBtn}>
              Cancelar
            </button>
            <button type="submit" disabled={busy || !phoneOk} className={saveBtn}>
              {busy ? "Guardando…" : "Guardar"}
            </button>
          </ModalActions>
        </form>
      </Modal>

      <Modal
        open={action?.kind === "pay"}
        onClose={close}
        title="Marcar como pagado"
        description={
          target ? (
            <>
              Se suman <b className="text-foreground">{formatUsd(target.amount)}</b> de{" "}
              <b className="text-foreground">{target.name}</b> a lo cobrado este mes y su
              vencimiento pasa al {formatDate(addMonthsIso(target.dueDate, 1))}.
            </>
          ) : undefined
        }
      >
        {formError ? <ModalError className="mb-2">{formError}</ModalError> : null}
        <ModalActions>
          <button type="button" onClick={close} disabled={busy} className={cancelBtn}>
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              target &&
              void run(
                `/api/debtors/${target.id}`,
                "PATCH",
                { markPaid: true },
                `Pago de ${target.name} registrado.`,
              )
            }
            className={saveBtn}
          >
            {busy ? "Guardando…" : "Confirmar pago"}
          </button>
        </ModalActions>
      </Modal>

      <Modal
        open={action?.kind === "delete"}
        onClose={close}
        title="Eliminar cliente"
        description={
          target ? (
            <>
              ¿Seguro que quieres eliminar a <b className="text-foreground">{target.name}</b>?
              Esta acción no se puede deshacer.
            </>
          ) : undefined
        }
      >
        {formError ? <ModalError className="mb-2">{formError}</ModalError> : null}
        <ModalActions>
          <button type="button" onClick={close} disabled={busy} className={cancelBtn}>
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              target &&
              void run(
                `/api/debtors/${target.id}`,
                "DELETE",
                undefined,
                `Eliminaste a ${target.name}.`,
              )
            }
            className="flex-1 rounded-full bg-danger py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
          >
            {busy ? "Eliminando…" : "Eliminar"}
          </button>
        </ModalActions>
      </Modal>
    </div>
  );
}
