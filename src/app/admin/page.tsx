"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { getPlan } from "@/lib/plans";
import { cn } from "@/lib/utils";

type BusinessRow = {
  id: string;
  name: string;
  email: string;
  plan: "simple" | "streaming";
  status: "pending" | "active" | "blocked";
  membershipExpiresAt: string | null;
  trialEndsAt: string | null;
  activatedAt: string | null;
  adminNotes: string | null;
  waSendMode: string | null;
  createdAt: string;
  accessOk: boolean;
  accessCode: string;
  onTrial: boolean;
  daysLeft: number;
};

type View = "pending" | "trial" | "active" | "expired" | "blocked";

const VIEW_LABEL: Record<View, string> = {
  pending: "Pendiente",
  trial: "En prueba",
  active: "Activo",
  expired: "Vencido",
  blocked: "Bloqueado",
};

const VIEW_BADGE: Record<View, string> = {
  pending: "bg-warning/15 text-warning",
  trial: "bg-surface text-foreground",
  active: "bg-success/15 text-success",
  expired: "bg-danger/10 text-danger",
  blocked: "bg-surface text-muted",
};

function viewOf(b: BusinessRow): View {
  if (b.status === "blocked") return "blocked";
  if (b.status === "pending") return "pending";
  if (!b.accessOk) return "expired";
  return b.onTrial ? "trial" : "active";
}

function sendModeLabel(mode: string | null) {
  if (mode === "manual") return "Envío manual";
  if (mode === "automatic") return "Envío automático";
  return "Envío sin elegir";
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("es-VE");

export default function AdminPage() {
  const router = useRouter();
  const [rows, setRows] = useState<BusinessRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | View>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adminName, setAdminName] = useState("Admin");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await fetch("/api/admin/auth/me");
      if (me.status === 401) {
        router.replace("/admin/login");
        return;
      }
      const meData = (await me.json()) as { admin?: { name?: string; username?: string } };
      setAdminName(meData.admin?.name || meData.admin?.username || "Admin");

      const res = await fetch("/api/admin/businesses");
      const data = (await res.json()) as {
        ok: boolean;
        businesses?: BusinessRow[];
        error?: string;
      };
      if (!data.ok) {
        setError(data.error || "No se pudo cargar.");
        return;
      }
      setRows(data.businesses || []);
    } catch {
      setError("Error de red.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<View, number> = { pending: 0, trial: 0, active: 0, expired: 0, blocked: 0 };
    for (const r of rows) c[viewOf(r)]++;
    return c;
  }, [rows]);

  const modeCounts = useMemo(() => {
    const automatic = rows.filter((r) => r.waSendMode === "automatic").length;
    const manual = rows.filter((r) => r.waSendMode === "manual").length;
    return { automatic, manual, none: rows.length - automatic - manual };
  }, [rows]);

  const filtered = useMemo(() => {
    if (filter === "all") return rows;
    return rows.filter((r) => viewOf(r) === filter);
  }, [rows, filter]);

  async function act(
    id: string,
    action: "activate" | "block" | "extend" | "set_plan",
    extra?: { days?: number; planId?: string; notes?: string },
  ) {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/businesses/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setError(data.error || "Acción fallida.");
        return;
      }
      await load();
    } catch {
      setError("Error de red.");
    } finally {
      setBusyId(null);
    }
  }

  async function logout() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.replace("/admin/login");
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="relative mx-auto max-w-5xl px-4 py-8">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/" className="font-display text-xl font-semibold">
              Salda<span className="text-danger">.</span> Admin
            </Link>
            <p className="mt-1 text-sm text-muted">
              Hola, {adminName}. Comercios registrados, pruebas gratis y activaciones.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-full border border-card-border px-3 py-1.5 text-xs"
            >
              Salir
            </button>
          </div>
        </header>

        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              { v: "trial", hint: "usando el mes gratis" },
              { v: "expired", hint: "por cobrar o renovar" },
              { v: "active", hint: "con plan pagado" },
              { v: "pending", hint: "registros antiguos" },
            ] as const
          ).map(({ v, hint }) => (
            <button
              key={v}
              type="button"
              onClick={() => setFilter(v)}
              className={cn(
                "rounded-2xl border bg-card p-4 text-left transition hover:border-foreground/30",
                v === "expired" && counts.expired > 0
                  ? "border-danger/30"
                  : "border-card-border",
              )}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {VIEW_LABEL[v]}
              </p>
              <p
                className={cn(
                  "mt-1 font-display text-3xl font-semibold",
                  v === "expired" && counts.expired > 0 && "text-danger",
                )}
              >
                {counts[v]}
              </p>
              <p className="text-xs text-muted">{hint}</p>
            </button>
          ))}
        </div>

        {rows.length > 0 ? (
          <p className="mb-5 rounded-2xl border border-card-border bg-card px-4 py-3 text-sm text-muted">
            Forma de envío elegida:{" "}
            <span className="font-semibold text-foreground">{modeCounts.automatic} automático</span>
            {" · "}
            <span className="font-semibold text-foreground">{modeCounts.manual} manual</span>
            {" · "}
            {modeCounts.none} sin elegir
          </p>
        ) : null}

        <div className="mb-4 flex flex-wrap gap-2">
          {(["all", "trial", "expired", "active", "pending", "blocked"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-medium transition",
                filter === f
                  ? "bg-accent text-accent-fg"
                  : "border border-card-border bg-card",
              )}
            >
              {f === "all" ? `Todos (${rows.length})` : `${VIEW_LABEL[f]} (${counts[f]})`}
            </button>
          ))}
        </div>

        {error ? <p className="mb-3 text-sm text-danger">{error}</p> : null}
        {loading ? (
          <p className="text-sm text-muted">Cargando comercios…</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted">No hay registros en este filtro.</p>
        ) : (
          <div className="space-y-3">
            {filtered.map((b) => {
              const view = viewOf(b);
              const label =
                view === "expired" && b.accessCode === "trial_ended"
                  ? "Prueba terminada"
                  : VIEW_LABEL[view];
              const timing =
                view === "trial"
                  ? `quedan ${b.daysLeft} día${b.daysLeft === 1 ? "" : "s"} de prueba`
                  : view === "active" && b.membershipExpiresAt
                    ? `vence ${fmtDate(b.membershipExpiresAt)}`
                    : view === "expired" && b.membershipExpiresAt
                      ? `venció ${fmtDate(b.membershipExpiresAt)}`
                      : null;
              return (
                <article
                  key={b.id}
                  className={cn(
                    "rounded-2xl border bg-card p-4 sm:p-5",
                    view === "expired" ? "border-danger/30" : "border-card-border",
                  )}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg font-semibold">{b.name}</h2>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                            VIEW_BADGE[view],
                          )}
                        >
                          {label}
                        </span>
                      </div>
                      <p className="break-all text-sm text-muted">{b.email}</p>
                      <p className="mt-2 text-xs text-muted">
                        Plan {getPlan(b.plan).name}
                        {timing ? (
                          <>
                            {" · "}
                            <span
                              className={cn(
                                "font-medium",
                                view === "expired" ? "text-danger" : "text-foreground",
                              )}
                            >
                              {timing}
                            </span>
                          </>
                        ) : null}
                        {" · "}registrado {fmtDate(b.createdAt)}
                        {" · "}
                        {sendModeLabel(b.waSendMode)}
                      </p>
                      {b.adminNotes ? (
                        <p className="mt-1 text-xs text-muted">Nota: {b.adminNotes}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() =>
                          void act(b.id, b.status === "active" ? "extend" : "activate", {
                            days: 30,
                          })
                        }
                        title="Suma 30 días pagados al final de lo vigente (incluido el mes gratis)"
                        className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg disabled:opacity-60"
                      >
                        {view === "active" ? "+30 días" : "Activar plan (+30 días)"}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() =>
                          void act(b.id, "set_plan", {
                            planId: b.plan === "simple" ? "streaming" : "simple",
                          })
                        }
                        className="rounded-full border border-card-border px-3 py-1.5 text-xs disabled:opacity-60"
                      >
                        Plan → {b.plan === "simple" ? "Servicios" : "Simple"}
                      </button>
                      {b.status !== "blocked" ? (
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => {
                            if (window.confirm(`¿Bloquear a ${b.name}? Perderá el acceso a Salda.`)) {
                              void act(b.id, "block");
                            }
                          }}
                          className="rounded-full border border-danger/40 px-3 py-1.5 text-xs text-danger disabled:opacity-60"
                        >
                          Bloquear
                        </button>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
