"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { getPlan } from "@/lib/plans";

type BusinessRow = {
  id: string;
  name: string;
  email: string;
  plan: "simple" | "streaming";
  status: "pending" | "active" | "blocked";
  membershipExpiresAt: string | null;
  activatedAt: string | null;
  adminNotes: string | null;
  createdAt: string;
  accessOk: boolean;
  accessCode: string;
};

const STATUS_LABEL: Record<string, string> = {
  pending: "Pendiente",
  active: "Activo",
  blocked: "Bloqueado",
  expired: "Vencido",
};

export default function AdminPage() {
  const router = useRouter();
  const [rows, setRows] = useState<BusinessRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "pending" | "active" | "blocked">("all");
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

  const filtered = useMemo(() => {
    if (filter === "all") return rows;
    return rows.filter((r) => r.status === filter);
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
      <div className="pointer-events-none absolute inset-0 bg-mesh" />
      <div className="relative mx-auto max-w-5xl px-4 py-8">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/" className="font-display text-xl font-semibold">
              Salda<span className="text-accent">.</span> Admin
            </Link>
            <p className="mt-1 text-sm text-muted">Hola, {adminName}. Solo activación de comercios.</p>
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

        <div className="mb-4 flex flex-wrap gap-2">
          {(["all", "pending", "active", "blocked"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                filter === f
                  ? "bg-accent text-accent-fg"
                  : "border border-card-border bg-card"
              }`}
            >
              {f === "all" ? "Todos" : STATUS_LABEL[f]}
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
              const displayStatus =
                b.status === "active" && !b.accessOk ? "expired" : b.status;
              return (
                <article
                  key={b.id}
                  className="rounded-2xl border border-card-border bg-card p-4 sm:p-5"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="font-display text-lg font-semibold">{b.name}</h2>
                      <p className="text-sm text-muted">{b.email}</p>
                      <p className="mt-2 text-xs text-muted">
                        Plan {getPlan(b.plan).name} ·{" "}
                        <span className="font-medium text-foreground">
                          {STATUS_LABEL[displayStatus] || displayStatus}
                        </span>
                        {b.membershipExpiresAt
                          ? ` · vence ${new Date(b.membershipExpiresAt).toLocaleDateString("es-VE")}`
                          : ""}
                        {" · "}
                        registrado {new Date(b.createdAt).toLocaleDateString("es-VE")}
                      </p>
                      {b.adminNotes ? (
                        <p className="mt-1 text-xs text-muted">Nota: {b.adminNotes}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => void act(b.id, "activate", { days: 30 })}
                        className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg disabled:opacity-60"
                      >
                        Activar 30d
                      </button>
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => void act(b.id, "extend", { days: 30 })}
                        className="rounded-full border border-card-border px-3 py-1.5 text-xs disabled:opacity-60"
                      >
                        +30 días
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
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => void act(b.id, "block")}
                        className="rounded-full border border-danger/40 px-3 py-1.5 text-xs text-danger disabled:opacity-60"
                      >
                        Bloquear
                      </button>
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
