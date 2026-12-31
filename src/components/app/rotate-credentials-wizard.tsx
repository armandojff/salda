"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Check, KeyRound, X } from "lucide-react";
import { ManualCredentialsList } from "@/components/app/manual-send";
import { useWorkspace } from "@/components/app/workspace-provider";
import { Modal, ModalActions } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { isTouchScreen } from "@/lib/viewport";

type WizMember = { id: string; name: string; phone?: string; status: "debe" | "pronto" | "ok" };

type WizAccount = {
  id: string;
  service: string;
  email: string;
  password?: string;
  members: WizMember[];
};

type SendState = "pending" | "sending" | "sent" | "error";

type StepResult = { accountId: string; skipped?: boolean; sent: number; failed: number };

export type RotateRun = {
  accountIds: string[];
  /** Personas recién eliminadas (0 = se abrió desde un aviso, sin pantalla de resumen). */
  removed: number;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const cancelBtn =
  "flex-1 rounded-full border border-card-border bg-background py-2.5 text-sm transition hover:border-accent/40 disabled:opacity-60";
const saveBtn =
  "flex-1 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-fg transition hover:brightness-110 disabled:opacity-60";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Tras eliminar personas: recorre cuenta por cuenta para guardar la clave nueva
 * y enviarla por WhatsApp a quienes siguen vigentes (nunca a los que deben).
 * Móntalo con una `key` distinta en cada recorrido para que empiece de cero.
 */
export function RotateCredentialsWizard({
  run,
  onClose,
  onPasswordSaved,
  onAllSent,
}: {
  run: RotateRun;
  onClose: () => void;
  /** La cuenta ya tiene clave nueva: el aviso de "cambiar clave" se cumplió. */
  onPasswordSaved: (accountId: string) => void;
  /** Todos los vigentes de la cuenta recibieron la clave nueva. */
  onAllSent: (accountId: string) => void;
}) {
  const { waRemaining, waLimit, refresh, waSendMode } = useWorkspace();
  const manual = waSendMode === "manual";
  /** Envío manual en curso: personas a las que ya se les abrió WhatsApp. */
  const [manualSent, setManualSent] = useState<string[] | null>(null);
  const manualSentRef = useRef<string[]>([]);
  const [accounts, setAccounts] = useState<WizAccount[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<number | "intro" | "done">(run.removed > 0 ? "intro" : 0);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sendState, setSendState] = useState<Record<string, SendState>>({});
  const [sendError, setSendError] = useState<string | null>(null);
  /** Paso terminado con fallos: espera a que el usuario pase a la siguiente cuenta. */
  const [waitNext, setWaitNext] = useState(false);
  const [results, setResults] = useState<StepResult[]>([]);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      run.accountIds.map(async (id) => {
        const res = await fetch(`/api/accounts?id=${encodeURIComponent(id)}&secrets=1`);
        const data = (await res.json()) as { ok: boolean; accounts?: WizAccount[] };
        return data.ok ? data.accounts?.[0] ?? null : null;
      }),
    )
      .then((list) => {
        if (cancelled) return;
        const found = list.filter((a): a is WizAccount => Boolean(a));
        if (found.length === 0) {
          setLoadError("No se pudieron cargar las cuentas.");
          return;
        }
        setAccounts(found);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Error de red al cargar las cuentas.");
      });
    return () => {
      cancelled = true;
    };
  }, [run]);

  const vigentes = (a: WizAccount) => a.members.filter((m) => m.status !== "debe");
  const current = typeof step === "number" && accounts ? accounts[step] : null;

  function close() {
    if (busy) return;
    onClose();
  }

  function goNext() {
    if (!accounts || typeof step !== "number") return;
    setPassword("");
    setError(null);
    setSendState({});
    setSendError(null);
    setWaitNext(false);
    setManualSent(null);
    setStep(step + 1 >= accounts.length ? "done" : step + 1);
  }

  function skip() {
    if (!current) return;
    setResults((prev) => [...prev, { accountId: current.id, skipped: true, sent: 0, failed: 0 }]);
    goNext();
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!current || busy) return;
    const next = password.trim();
    if (!next) {
      setError("Escribe la clave nueva.");
      return;
    }
    if (current.password && next === current.password) {
      setError(`Es la misma clave de antes. Cámbiala primero en ${current.service}.`);
      return;
    }

    setBusy(true);
    setError(null);
    setSendError(null);
    try {
      const res = await fetch(`/api/accounts/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: next }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error || "No se pudo guardar la clave.");
        return;
      }
    } catch {
      setError("Error de red al guardar la clave.");
      return;
    } finally {
      setBusy(false);
    }
    onPasswordSaved(current.id);

    const targets = vigentes(current);
    if (targets.length === 0) {
      onAllSent(current.id);
      setResults((prev) => [...prev, { accountId: current.id, sent: 0, failed: 0 }]);
      goNext();
      return;
    }

    if (manual) {
      manualSentRef.current = [];
      setManualSent([]);
      return;
    }

    setBusy(true);
    const state: Record<string, SendState> = Object.fromEntries(
      targets.map((m) => [m.id, "pending" as SendState]),
    );
    setSendState({ ...state });
    let sent = 0;
    let failed = 0;
    let lastError: string | null = null;
    let quotaOut = false;
    for (const m of targets) {
      if (quotaOut) {
        state[m.id] = "error";
        failed += 1;
        continue;
      }
      state[m.id] = "sending";
      setSendState({ ...state });
      try {
        const res = await fetch(`/api/accounts/${current.id}/send-credentials`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ memberId: m.id, sendMode: "automatic" }),
        });
        const data = (await res.json()) as { ok: boolean; error?: string };
        if (data.ok) {
          state[m.id] = "sent";
          sent += 1;
        } else {
          state[m.id] = "error";
          failed += 1;
          lastError = data.error || "No se pudo enviar.";
          if (res.status === 402) quotaOut = true;
        }
      } catch {
        state[m.id] = "error";
        failed += 1;
        lastError = "Error de red al enviar.";
      }
      setSendState({ ...state });
    }
    await refresh();
    setBusy(false);
    setResults((prev) => [...prev, { accountId: current.id, sent, failed }]);
    if (failed === 0) {
      onAllSent(current.id);
      await sleep(600);
      goNext();
    } else {
      setSendError(
        `${lastError ?? "Hubo fallos."} La clave quedó guardada; puedes reenviarla luego con "Enviar notificaciones".`,
      );
      setWaitNext(true);
    }
  }

  const loading = !accounts && !loadError;

  if (loadError || loading) {
    return (
      <Modal open onClose={close} title="Cambiar claves">
        <p className={cn("text-sm", loadError ? "text-danger" : "text-muted")}>
          {loadError ?? "Cargando cuentas…"}
        </p>
        {loadError ? (
          <ModalActions>
            <button type="button" onClick={close} className={cancelBtn}>
              Cerrar
            </button>
          </ModalActions>
        ) : null}
      </Modal>
    );
  }

  const list = accounts!;

  if (step === "intro") {
    const total = list.reduce((n, a) => n + vigentes(a).length, 0);
    return (
      <Modal
        open
        onClose={close}
        title={`Eliminaste ${plural(run.removed, "persona", "personas")}`}
        description={
          <>
            Quienes sacaste todavía conocen la clave de{" "}
            {list.length === 1 ? "esta cuenta" : `estas ${list.length} cuentas`}. Cámbiala ahora y{" "}
            {manual ? "envíale la nueva desde tu WhatsApp a" : "Salda le envía la nueva a"}{" "}
            {plural(total, "persona que sigue", "personas que siguen")} pagando.
          </>
        }
      >
        <ul className="divide-y divide-card-border rounded-xl border border-card-border">
          {list.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
              <span className="min-w-0 truncate">
                <span className="font-semibold">{a.service}</span>{" "}
                <span className="text-muted">· {a.email}</span>
              </span>
              <span className="shrink-0 text-xs text-muted">
                {plural(vigentes(a).length, "vigente", "vigentes")}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">
          Si lo dejas para después, quedará el aviso &quot;Cambiar la clave&quot;{" "}
          {list.length === 1 ? "en la cuenta" : "en cada cuenta"}.
        </p>
        <ModalActions>
          <button type="button" onClick={close} className={cancelBtn}>
            Más tarde
          </button>
          <button type="button" onClick={() => setStep(0)} className={saveBtn}>
            Cambiar claves ahora
          </button>
        </ModalActions>
      </Modal>
    );
  }

  if (step === "done") {
    const sent = results.reduce((n, r) => n + r.sent, 0);
    const changed = results.filter((r) => !r.skipped).length;
    return (
      <Modal
        open
        onClose={close}
        title="Listo"
        description={
          <>
            {plural(changed, "clave actualizada", "claves actualizadas")} ·{" "}
            {plural(sent, "persona recibió", "personas recibieron")} la nueva
            {sent ? ` (usó ${plural(sent, "aviso", "avisos")})` : ""}.
          </>
        }
      >
        <ul className="divide-y divide-card-border rounded-xl border border-card-border">
          {results.map((r) => {
            const a = list.find((x) => x.id === r.accountId);
            if (!a) return null;
            return (
              <li key={r.accountId} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                <span className="min-w-0 truncate">
                  <span className="font-semibold">{a.service}</span>{" "}
                  <span className="text-muted">· {a.email}</span>
                </span>
                <span
                  className={cn(
                    "shrink-0 text-xs",
                    r.skipped || r.failed ? "font-semibold text-warning" : "text-muted",
                  )}
                >
                  {r.skipped
                    ? "Pendiente · queda el aviso"
                    : r.failed
                      ? manual
                        ? `Enviada a ${r.sent} de ${r.sent + r.failed}`
                        : `Enviada a ${r.sent} · fallaron ${r.failed}`
                      : r.sent
                        ? `Enviada a ${r.sent}`
                        : "Guardada, sin envíos"}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-muted">
          Cupo WhatsApp: te quedan <span className="font-semibold text-foreground">{waRemaining}</span>{" "}
          de {waLimit}.
        </p>
        <ModalActions>
          <button type="button" onClick={close} className={saveBtn}>
            Cerrar
          </button>
        </ModalActions>
      </Modal>
    );
  }

  if (!current) return null;
  const targets = vigentes(current);
  const owing = current.members.length - targets.length;
  const sending = Object.keys(sendState).length > 0;
  const sentCount = Object.values(sendState).filter((s) => s === "sent").length;
  const idx = step as number;

  function finishManual() {
    if (!current || !manualSent) return;
    const sent = manualSent.length;
    const failed = targets.length - sent;
    setResults((prev) => [...prev, { accountId: current.id, sent, failed }]);
    goNext();
  }

  return (
    <Modal open onClose={close} title={current.service} description={current.email}>
      <div className="-mt-2 mb-4 flex items-center justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
          Cambiar claves · {idx + 1} de {list.length}
        </span>
        <span className="flex gap-1">
          {list.map((a, k) => {
            const r = results.find((x) => x.accountId === a.id);
            return (
              <span
                key={a.id}
                className={cn(
                  "h-1 w-5 rounded-full",
                  r
                    ? r.skipped || r.failed
                      ? "bg-warning"
                      : "bg-success"
                    : k === idx
                      ? "bg-foreground"
                      : "bg-card-border",
                )}
              />
            );
          })}
        </span>
      </div>

      {manualSent ? (
        <div key={current.id} className="space-y-3">
          <p className="text-sm text-muted">
            Clave guardada. Abre WhatsApp para cada persona y toca Enviar.
          </p>
          <ManualCredentialsList
            accountId={current.id}
            members={targets}
            sentIds={manualSent}
            onSent={(id) => {
              const next = manualSentRef.current.includes(id)
                ? manualSentRef.current
                : [...manualSentRef.current, id];
              manualSentRef.current = next;
              setManualSent(next);
              if (next.length === targets.length) onAllSent(current.id);
            }}
          />
          {manualSent.length < targets.length ? (
            <p className="text-xs text-muted">
              Si sigues sin enviar a todos, quedará un aviso en la cuenta para hacerlo luego.
            </p>
          ) : null}
          <ModalActions>
            <button type="button" onClick={finishManual} className={saveBtn}>
              Siguiente
            </button>
          </ModalActions>
        </div>
      ) : (
        <form key={current.id} onSubmit={save} className="space-y-3">
          <ol className="list-decimal space-y-0.5 pl-5 text-sm text-muted">
            <li>
              Entra a <span className="font-semibold text-foreground">{current.service}</span> y cambia
              la clave de esta cuenta.
            </li>
            <li>Escribe aquí la clave nueva.</li>
            <li>
              {manual
                ? "Envíasela desde tu WhatsApp a quienes siguen."
                : "Salda se la envía por WhatsApp a quienes siguen."}
            </li>
          </ol>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Clave nueva</span>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                disabled={busy || sending}
                // En el teléfono el teclado taparía las instrucciones.
                autoFocus={!isTouchScreen()}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={current.password ? `Clave actual: ${current.password}` : "Clave nueva"}
                className="w-full rounded-xl border border-card-border bg-background py-2.5 pl-9 pr-3 text-sm outline-none ring-accent focus:ring-2 disabled:opacity-70"
              />
            </div>
          </label>
          {error ? <p className="text-sm text-danger">{error}</p> : null}

          <div className="rounded-xl border border-card-border p-3">
            <p className="text-xs font-semibold">
              {targets.length
                ? `Recibirán la clave nueva (${targets.length})`
                : "Nadie vigente en esta cuenta"}
            </p>
            {targets.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {targets.map((m) => {
                  const st = sendState[m.id];
                  return (
                    <span
                      key={m.id}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
                        st === "sent"
                          ? "bg-success/15 text-success"
                          : st === "error"
                            ? "bg-danger/10 text-danger"
                            : st === "sending"
                              ? "bg-surface outline-dashed outline-1 outline-muted"
                              : "bg-surface",
                      )}
                    >
                      {st === "sent" ? (
                        <Check className="h-3 w-3" />
                      ) : st === "error" ? (
                        <X className="h-3 w-3" />
                      ) : (
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            m.status === "pronto" ? "bg-warning" : "bg-success",
                          )}
                        />
                      )}
                      {m.name}
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="mt-1 text-xs text-muted">Solo se guarda la clave; no se envía nada.</p>
            )}
            {owing ? (
              <p className="mt-2 text-xs text-muted">
                No se envía a {plural(owing, "persona que debe", "personas que deben")}.
              </p>
            ) : null}
          </div>

          {targets.length ? (
            <p className={cn("text-xs", targets.length > waRemaining ? "text-warning" : "text-muted")}>
              Usa {plural(targets.length, "aviso", "avisos")} · te quedan {waRemaining} de {waLimit}.
              {targets.length > waRemaining && !sending
                ? " No alcanza para todos: algunos no se enviarán."
                : ""}
            </p>
          ) : null}
          {sendError ? <p className="text-sm text-danger">{sendError}</p> : null}

          <ModalActions>
            {waitNext ? (
              <button type="button" onClick={goNext} className={saveBtn}>
                Siguiente
              </button>
            ) : (
              <>
                <button type="button" onClick={close} disabled={busy} className={cn(cancelBtn, "max-sm:hidden")}>
                  Más tarde
                </button>
                <button type="button" onClick={skip} disabled={busy || sending} className={cancelBtn}>
                  Omitir
                </button>
                <button type="submit" disabled={busy || sending} className={saveBtn}>
                  {sending
                    ? `Enviando ${sentCount}/${targets.length}…`
                    : busy
                      ? "Guardando…"
                      : targets.length
                        ? manual
                          ? "Guardar y seguir"
                          : `Guardar y enviar`
                        : "Guardar clave"}
                </button>
              </>
            )}
          </ModalActions>
        </form>
      )}
    </Modal>
  );
}
