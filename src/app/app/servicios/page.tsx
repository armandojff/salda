"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, List, Pencil, Plus, Search, Send, Trash2, User, X } from "lucide-react";
import { useWorkspace } from "@/components/app/workspace-provider";
import { SendCredentialsModal } from "@/components/app/send-credentials-modal";
import {
  DatePicker,
  addDaysIso,
  daysFromToday,
  formatShortDate,
  todayIso,
} from "@/components/ui/date-picker";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { Modal, ModalActions } from "@/components/ui/modal";
import { statusClass, type DebtorStatus } from "@/lib/demo-data";
import { SERVICE_OPTIONS } from "@/lib/service-options";
import { cn } from "@/lib/utils";

type Member = {
  id: string;
  name: string;
  phone: string;
  amount: number;
  dueDate: string;
  status: DebtorStatus;
};

type Account = {
  id: string;
  service: string;
  email: string;
  hasPassword?: boolean;
  password?: string;
  /** La clave no se pudo descifrar (otro CREDENTIALS_SECRET). */
  passwordError?: boolean;
  status: "ok" | "down";
  members: Member[];
};

/** Avisos entre pasos (casos 2, 3, 5 y 7): banners pegados a la tarjeta del servicio. */
type Notice = {
  id: number;
  accountId: string;
  type: "added" | "credsChanged" | "removed" | "renewed";
  memberId?: string;
  name?: string;
};

const inputClass =
  "w-full rounded-xl border border-card-border bg-background px-3 py-2.5 text-sm outline-none ring-accent focus:ring-2";

const filterLabel = "block text-[11px] font-semibold uppercase tracking-wider text-muted";

const cancelBtn =
  "flex-1 rounded-full border border-card-border bg-background py-2.5 text-sm transition hover:border-accent/40";
const saveBtn =
  "flex-1 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-fg transition hover:brightness-110 disabled:opacity-60";

/** Columnas de la tabla en pantallas medianas y grandes (en móvil cada fila es una tarjeta). */
const ROW_GRID =
  "lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_64px_92px_minmax(0,150px)] lg:items-center lg:gap-4";

/** Nombres del estado de una persona dentro de un servicio (filtro y etiqueta de la fila). */
const memberStatusLabel: Record<DebtorStatus, string> = {
  debe: "Vencido",
  pronto: "Por vencer",
  ok: "Activo",
};

const STATUS_ORDER: DebtorStatus[] = ["debe", "pronto", "ok"];

const statusDot: Record<DebtorStatus, string> = {
  debe: "bg-danger",
  pronto: "bg-warning",
  ok: "bg-success",
};

const ringColor: Record<DebtorStatus, string> = {
  ok: "var(--success)",
  pronto: "var(--warning)",
  debe: "var(--danger)",
};

function relativeLabel(days: number) {
  if (days === 0) return "vence hoy";
  if (days === 1) return "vence mañana";
  if (days > 1) return `vence en ${days} días`;
  if (days === -1) return "venció ayer";
  return `venció hace ${-days} días`;
}

/** Anillo de días (como en las tarjetas): el color marca el estado y el número los días. */
function DueRing({ member, onClick }: { member: Member; onClick: () => void }) {
  const days = daysFromToday(member.dueDate);
  const red = member.status === "debe";
  const pct = red ? 100 : Math.max(6, Math.min(100, (days / 30) * 100));
  const text = red ? `−${Math.abs(days)}d` : `${days}d`;
  const tip = `${formatShortDate(member.dueDate)} · ${relativeLabel(days)}`;

  return (
    <button
      type="button"
      onClick={onClick}
      title={`${tip} (toca para cambiar la fecha)`}
      aria-label={`Vencimiento: ${tip}. Cambiar fecha`}
      className="group -m-1 inline-flex rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span
        className="grid h-11 w-11 place-items-center rounded-full transition-transform duration-200 group-hover:scale-110"
        style={{
          background: `conic-gradient(${ringColor[member.status]} ${pct}%, var(--card-border) 0)`,
        }}
      >
        <span className="grid h-[34px] w-[34px] place-items-center rounded-full bg-card text-[11px] font-bold">
          {text}
        </span>
      </span>
    </button>
  );
}

function noticeContent(n: Notice) {
  const who = n.name ? <span className="font-semibold text-foreground">{n.name}</span> : null;
  switch (n.type) {
    case "added":
      return {
        title: "Persona agregada",
        text: (
          <>
            Agregaste a {who}. Recuerda enviarle las credenciales del servicio digital.
          </>
        ),
        action: "Enviar notificaciones",
      };
    case "credsChanged":
      return {
        title: "Credenciales actualizadas",
        text: (
          <>
            Cambiaste el correo y/o la clave del servicio digital. Recuerda enviar las nuevas
            credenciales a las personas.
          </>
        ),
        action: "Enviar notificaciones",
      };
    case "removed":
      return {
        title: "Persona eliminada",
        text: (
          <>
            Eliminaste a {who}. Esta persona aún conoce la clave. Recuerda cambiarla para que no
            pueda seguir usando el servicio digital.
          </>
        ),
        action: "Editar correo y clave",
      };
    case "renewed":
      return {
        title: "Persona renovada",
        text: (
          <>
            Renovaste a {who}. Es posible que mientras estuvo vencido se haya cambiado el correo o
            la clave y no la recibió. Recuerda enviarle las credenciales vigentes.
          </>
        ),
        action: "Enviar notificaciones",
      };
  }
}

export default function ServiciosPage() {
  const { planId, loading: wsLoading } = useWorkspace();
  const router = useRouter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  /** Búsqueda cuyo resultado está en `accounts` (para no mostrar resultados de otra búsqueda). */
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  /** Total de servicios guardados (solo para el aviso inicial). */
  const [total, setTotal] = useState<number | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  // Filtros de la barra (todos opcionales y combinables).
  const [serviceSel, setServiceSel] = useState(""); // "" = todos, "Otro" = nombre escrito
  const [serviceOther, setServiceOther] = useState("");
  const [person, setPerson] = useState("");
  const [statuses, setStatuses] = useState<DebtorStatus[]>([]);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  /** "Ver todos": lista todos los registros sin filtros. */
  const [showAll, setShowAll] = useState(false);
  const [saving, setSaving] = useState(false);

  const [openCreate, setOpenCreate] = useState(false);
  const [customService, setCustomService] = useState(false);
  const [addPersonFor, setAddPersonFor] = useState<string | null>(null);
  const [editAccountId, setEditAccountId] = useState<string | null>(null);
  const [editMember, setEditMember] = useState<{ accountId: string; member: Member } | null>(
    null,
  );
  const [dateTarget, setDateTarget] = useState<{
    accountId: string;
    member: Member;
    renew: boolean;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  /** Cambios pendientes de avisar por servicio (el contador del botón "Enviar notificaciones"). */
  const [pending, setPending] = useState<Record<string, number>>({});
  const [sendFor, setSendFor] = useState<{
    accountId: string;
    preselect?: string[];
    /** Todas las personas del servicio (cuando la lista en pantalla está filtrada). */
    members?: Member[];
  } | null>(null);
  const noticeSeq = useRef(0);
  const latestKey = useRef("");
  /** Servicios con aviso pendiente: siguen visibles aunque ya no coincidan con el filtro. */
  const keepIds = useRef<Set<string>>(new Set());

  const serviceName =
    serviceSel === "Otro" ? serviceOther.trim() : serviceSel;
  const personName = person.trim();
  const hasFilters = Boolean(serviceName || personName || statuses.length || dateFrom);
  /** Hay algo que consultar: filtros activos o "Ver todos". */
  const searching = showAll || hasFilters;
  /** Solo se filtra a nivel de persona (el servicio completo no se recorta por nombre). */
  const memberFiltered =
    !showAll && Boolean(personName || statuses.length || dateFrom);
  const typing = Boolean(personName || (serviceSel === "Otro" && serviceName));
  const searchKey = showAll
    ? "all"
    : JSON.stringify([serviceName, personName, [...statuses].sort(), dateFrom, dateTo]);

  /**
   * Los servicios NO se cargan al entrar: solo se piden cuando el usuario filtra
   * o pulsa "Ver todos" (el servidor devuelve solo lo que coincide).
   */
  const load = useCallback(async () => {
    latestKey.current = searchKey;
    setError(null);
    try {
      const params = new URLSearchParams({ secrets: "1" }); // la clave se muestra en texto claro
      if (showAll) {
        params.set("all", "1");
      } else {
        if (serviceName) params.set("service", serviceName);
        if (personName) params.set("person", personName);
        if (statuses.length) params.set("status", statuses.join(","));
        if (dateFrom) {
          params.set("from", dateFrom);
          params.set("to", dateTo || dateFrom);
        }
        if (keepIds.current.size) params.set("keep", [...keepIds.current].join(","));
      }
      const res = await fetch(`/api/accounts?${params.toString()}`);
      const data = (await res.json()) as {
        ok: boolean;
        accounts?: Account[];
        total?: number;
        error?: string;
      };
      if (latestKey.current !== searchKey) return; // llegó tarde: ya hay otra búsqueda
      if (!data.ok) {
        setError(data.error || "No se pudieron cargar los servicios.");
        return;
      }
      setAccounts(data.accounts || []);
      setTotal(data.total ?? null);
      setLoadedKey(searchKey);
    } catch {
      setError("Error de red o base de datos.");
    }
  }, [searchKey, showAll, serviceName, personName, statuses, dateFrom, dateTo]);

  useEffect(() => {
    if (wsLoading) return;
    if (planId !== "streaming") {
      router.replace("/app/deudores");
      return;
    }
    // Pequeña espera mientras escribe para no consultar en cada tecla.
    const t = setTimeout(() => void load(), typing ? 300 : 0);
    return () => clearTimeout(t);
  }, [wsLoading, planId, router, load, typing, reloadTick]);

  // Los servicios con aviso pendiente se mantienen en la lista.
  useEffect(() => {
    keepIds.current = new Set(notices.map((n) => n.accountId));
  }, [notices]);

  const accountById = useCallback(
    (id: string | null | undefined) => accounts.find((a) => a.id === id) ?? null,
    [accounts],
  );

  const resultsReady = loadedKey === searchKey;
  const filtered = useMemo(
    () => (searching && resultsReady ? accounts : []),
    [searching, resultsReady, accounts],
  );

  /** Muestra un aviso entre pasos y suma un cambio pendiente de notificar. */
  function pushNotice(n: Omit<Notice, "id">) {
    const id = ++noticeSeq.current;
    setNotices((prev) => [...prev, { ...n, id }]);
    setPending((prev) => ({ ...prev, [n.accountId]: (prev[n.accountId] ?? 0) + 1 }));
    // Lleva el aviso a la vista sin mover al usuario más de lo necesario.
    setTimeout(() => {
      document
        .getElementById(`notice-${id}`)
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 120);
  }

  function dismissNotice(id: number) {
    setNotices((prev) => prev.filter((n) => n.id !== id));
  }

  function openAddPerson(accountId: string) {
    setFormError(null);
    setAddPersonFor(accountId);
  }

  function openEditAccount(accountId: string) {
    setFormError(null);
    setEditAccountId(accountId);
  }

  function openDate(accountId: string, member: Member, renew: boolean) {
    setFormError(null);
    setDateTarget({ accountId, member, renew });
  }

  async function openSend(accountId: string, preselect?: string[]) {
    // Con filtros por persona la lista está recortada: trae el servicio completo para enviar.
    if (memberFiltered) {
      try {
        const res = await fetch(`/api/accounts?id=${encodeURIComponent(accountId)}`);
        const data = (await res.json()) as { ok: boolean; accounts?: Account[] };
        const full = data.ok ? data.accounts?.[0] : undefined;
        if (full) {
          setSendFor({ accountId, preselect, members: full.members });
          return;
        }
      } catch {
        // Si falla, se usa la lista que ya está en pantalla.
      }
    }
    setSendFor({ accountId, preselect });
  }

  function runNoticeAction(n: Notice) {
    dismissNotice(n.id);
    if (n.type === "removed") {
      openEditAccount(n.accountId);
    } else {
      openSend(n.accountId, n.memberId ? [n.memberId] : undefined);
    }
  }

  // CASO 1: agregar servicio (sin aviso: aún no hay personas)
  async function createAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const form = new FormData(e.currentTarget);
    const serviceSelect = String(form.get("serviceSelect") || "");
    const serviceOther = String(form.get("serviceOther") || "").trim();
    const service = serviceSelect === "Otro" ? serviceOther : serviceSelect;

    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service,
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setFormError(data.error || "No se pudo crear el servicio.");
        return;
      }
      setOpenCreate(false);
      setCustomService(false);
      // Muestra el servicio recién creado filtrando solo por su nombre.
      setShowAll(false);
      setPerson("");
      setStatuses([]);
      setDateFrom("");
      setDateTo("");
      if ((SERVICE_OPTIONS as readonly string[]).includes(service) && service !== "Otro") {
        setServiceSel(service);
        setServiceOther("");
      } else {
        setServiceSel("Otro");
        setServiceOther(service);
      }
      setReloadTick((t) => t + 1);
    } finally {
      setSaving(false);
    }
  }

  // CASO 2: agregar persona → aviso "Agregaste a …"
  async function addMember(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!addPersonFor) return;
    const form = new FormData(e.currentTarget);
    if (!form.get("dueDate")) {
      setFormError("Elige la fecha de vencimiento en el calendario.");
      return;
    }
    setSaving(true);
    setFormError(null);
    const accountId = addPersonFor;
    try {
      const res = await fetch(`/api/accounts/${accountId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          phone: form.get("phone"),
          amount: form.get("amount") || "",
          dueDate: form.get("dueDate"),
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        member?: { id: string; name: string };
      };
      if (!data.ok || !data.member) {
        setFormError(data.error || "No se pudo agregar persona.");
        return;
      }
      setAddPersonFor(null);
      keepIds.current.add(accountId);
      await load();
      pushNotice({
        type: "added",
        accountId,
        memberId: data.member.id,
        name: data.member.name,
      });
    } finally {
      setSaving(false);
    }
  }

  // CASO 3: editar correo / clave → aviso "Cambiaste el correo y/o la clave…"
  async function saveCredentials(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editAccountId) return;
    setSaving(true);
    setFormError(null);
    const form = new FormData(e.currentTarget);
    const accountId = editAccountId;
    try {
      const res = await fetch(`/api/accounts/${accountId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password") || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        credentialsChanged?: boolean;
      };
      if (!data.ok) {
        setFormError(data.error || "No se pudo guardar.");
        return;
      }
      setEditAccountId(null);
      keepIds.current.add(accountId);
      await load();
      if (data.credentialsChanged) {
        pushNotice({ type: "credsChanged", accountId });
      }
    } finally {
      setSaving(false);
    }
  }

  // CASO 4: editar nombre / número (sin aviso)
  async function saveMember(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editMember) return;
    setSaving(true);
    setFormError(null);
    const form = new FormData(e.currentTarget);
    try {
      const res = await fetch(
        `/api/accounts/${editMember.accountId}/members/${editMember.member.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.get("name"),
            phone: form.get("phone"),
            amount: form.get("amount") || "",
          }),
        },
      );
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setFormError(data.error || "No se pudo guardar.");
        return;
      }
      setEditMember(null);
      await load();
    } finally {
      setSaving(false);
    }
  }

  // CASO 5: eliminar persona (Sí / No en la fila) → aviso de cambiar la clave
  async function deleteMember(accountId: string, member: Member) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/accounts/${accountId}/members/${member.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { ok: boolean; error?: string; removedName?: string };
      if (!data.ok) {
        setError(data.error || "No se pudo eliminar.");
        return;
      }
      setConfirmDeleteId(null);
      keepIds.current.add(accountId);
      await load();
      pushNotice({ type: "removed", accountId, name: data.removedName || member.name });
    } finally {
      setSaving(false);
    }
  }

  // CASO 7: cambiar fecha / renovar (el aviso solo sale si pasa de rojo a verde)
  async function saveDueDate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dateTarget) return;
    const form = new FormData(e.currentTarget);
    if (!form.get("dueDate")) {
      setFormError("Elige una fecha en el calendario.");
      return;
    }
    setSaving(true);
    setFormError(null);
    const { accountId, member } = dateTarget;
    try {
      const res = await fetch(`/api/accounts/${accountId}/members/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dueDate: form.get("dueDate") }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        renewed?: boolean;
        stillOverdue?: boolean;
      };
      if (!data.ok) {
        setFormError(data.error || "No se pudo guardar la fecha.");
        return;
      }
      if (data.stillOverdue) {
        await load();
        setFormError(
          "Esa fecha ya está vencida, así que la persona sigue en rojo. Elige una fecha futura para renovarla.",
        );
        return;
      }
      setDateTarget(null);
      keepIds.current.add(accountId);
      await load();
      if (data.renewed) {
        pushNotice({ type: "renewed", accountId, memberId: member.id, name: member.name });
      }
    } finally {
      setSaving(false);
    }
  }

  const sendAccount = sendFor ? accountById(sendFor.accountId) : null;
  const editAccount = accountById(editAccountId);
  const addPersonAccount = accountById(addPersonFor);

  function clearFilters() {
    setServiceSel("");
    setServiceOther("");
    setPerson("");
    setStatuses([]);
    setDateFrom("");
    setDateTo("");
  }

  /** "Ver todos": lista todos los registros sin filtros. */
  function viewAll() {
    clearFilters();
    setShowAll(true);
  }

  const activeFilterChips: Array<{ key: string; label: string; remove: () => void }> = [];
  if (serviceName) {
    activeFilterChips.push({
      key: "service",
      label: `Servicio: ${serviceName}`,
      remove: () => {
        setServiceSel("");
        setServiceOther("");
      },
    });
  }
  if (personName) {
    activeFilterChips.push({
      key: "person",
      label: `Persona: ${personName}`,
      remove: () => setPerson(""),
    });
  }
  for (const s of STATUS_ORDER) {
    if (statuses.includes(s)) {
      activeFilterChips.push({
        key: `status-${s}`,
        label: memberStatusLabel[s],
        remove: () => setStatuses((prev) => prev.filter((x) => x !== s)),
      });
    }
  }
  if (dateFrom) {
    activeFilterChips.push({
      key: "date",
      label: `Vence: ${
        dateFrom === dateTo || !dateTo
          ? formatShortDate(dateFrom)
          : `${formatShortDate(dateFrom)} → ${formatShortDate(dateTo)}`
      }`,
      remove: () => {
        setDateFrom("");
        setDateTo("");
      },
    });
  }

  if (wsLoading || planId !== "streaming") {
    return <p className="text-sm text-muted">Cargando servicios…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            Servicios
          </h1>
          <p className="mt-1 text-muted">
            Netflix, Spotify y más. Personas por servicio y envío de credenciales cuando tú decidas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setOpenCreate(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition hover:brightness-110"
        >
          <Plus className="h-4 w-4" /> Agregar servicio
        </button>
      </div>

      <section className="relative rounded-2xl border border-card-border bg-card p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="min-w-0 space-y-1.5">
            <label htmlFor="f-service" className={filterLabel}>
              Servicio
            </label>
            <select
              id="f-service"
              value={serviceSel}
              onChange={(e) => {
                setShowAll(false);
                setServiceSel(e.target.value);
                if (e.target.value !== "Otro") setServiceOther("");
              }}
              className={inputClass}
            >
              <option value="">Todos los servicios</option>
              {SERVICE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt === "Otro" ? "Otro…" : opt}
                </option>
              ))}
            </select>
            {serviceSel === "Otro" ? (
              <input
                value={serviceOther}
                onChange={(e) => {
                  setShowAll(false);
                  setServiceOther(e.target.value);
                }}
                placeholder="Nombre del servicio"
                aria-label="Nombre del servicio"
                autoFocus
                className={inputClass}
              />
            ) : null}
          </div>

          <div className="min-w-0 space-y-1.5">
            <label htmlFor="f-person" className={filterLabel}>
              Persona
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="f-person"
                value={person}
                onChange={(e) => {
                  setShowAll(false);
                  setPerson(e.target.value);
                }}
                placeholder="Nombre de la persona"
                autoComplete="off"
                className={cn(inputClass, "pl-9", person && "pr-9")}
              />
              {person ? (
                <button
                  type="button"
                  onClick={() => setPerson("")}
                  aria-label="Borrar nombre"
                  className="absolute right-2.5 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded-full bg-card-border/60 text-muted transition hover:bg-accent hover:text-accent-fg"
                >
                  <X className="h-3 w-3" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="min-w-0 space-y-1.5 lg:order-4 lg:col-span-3">
            <span className={filterLabel}>Estado</span>
            <div className="flex flex-wrap gap-2">
              {STATUS_ORDER.map((s) => {
                const on = statuses.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setShowAll(false);
                      setStatuses((prev) =>
                        prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s],
                      );
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition",
                      on
                        ? "border-transparent bg-accent text-accent-fg"
                        : "border-card-border bg-background hover:border-accent/50",
                    )}
                  >
                    <span className={cn("h-2 w-2 rounded-full", statusDot[s])} />
                    {memberStatusLabel[s]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 space-y-1.5 lg:order-3">
            <span className={filterLabel}>Vence entre</span>
            <DateRangePicker
              from={dateFrom}
              to={dateTo}
              onChange={(f, t) => {
                setShowAll(false);
                setDateFrom(f);
                setDateTo(t);
              }}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-card-border pt-3">
          {showAll ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-3 py-1.5 text-xs font-semibold">
              Mostrando todos los registros
              <button
                type="button"
                onClick={() => setShowAll(false)}
                aria-label="Quitar"
                className="grid h-4 w-4 place-items-center rounded-full text-muted transition hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ) : (
            activeFilterChips.map((c) => (
              <span
                key={c.key}
                className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft py-1 pl-3 pr-1.5 text-xs font-semibold"
              >
                {c.label}
                <button
                  type="button"
                  onClick={c.remove}
                  aria-label={`Quitar ${c.label}`}
                  className="grid h-5 w-5 place-items-center rounded-full text-muted transition hover:bg-accent hover:text-accent-fg"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))
          )}
          {hasFilters && !showAll ? (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-full border border-card-border px-3 py-1.5 text-xs transition hover:border-accent/40"
            >
              Limpiar filtros
            </button>
          ) : null}
          {!showAll && !hasFilters ? (
            <span className="text-xs text-muted">Usa los filtros que necesites; todos son opcionales.</span>
          ) : null}
          <button
            type="button"
            onClick={() => (showAll ? setShowAll(false) : viewAll())}
            aria-pressed={showAll}
            className={cn(
              "ml-auto inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
              showAll
                ? "border-transparent bg-accent text-accent-fg"
                : "border-accent/50 text-accent hover:bg-accent-soft",
            )}
          >
            <List className="h-3.5 w-3.5" /> Ver todos los registros
          </button>
        </div>
      </section>

      {error ? <p className="text-sm text-danger">{error}</p> : null}

      {!searching ? (
        <div className="rounded-2xl border border-dashed border-card-border px-4 py-10 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent-soft text-accent">
            <Search className="h-5 w-5" />
          </span>
          <p className="mt-3 font-display text-lg font-semibold">Elige un filtro para buscar</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            Filtra por servicio, persona, estado o fecha de vencimiento. Así el módulo carga rápido
            y solo ves lo que necesitas.
            {total === null
              ? ""
              : total === 0
                ? " Aún no tienes servicios: agrega el primero."
                : ` Tienes ${total} servicio${total === 1 ? "" : "s"} guardado${total === 1 ? "" : "s"}.`}
          </p>
          {total ? (
            <button
              type="button"
              onClick={viewAll}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-accent/50 px-4 py-2 text-xs font-semibold text-accent transition hover:bg-accent-soft"
            >
              <List className="h-3.5 w-3.5" /> Ver todos los registros
            </button>
          ) : null}
        </div>
      ) : !resultsReady ? (
        <p className="text-sm text-muted">Buscando…</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted">No hay resultados con esos filtros.</p>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-muted">
            {filtered.length} servicio{filtered.length === 1 ? "" : "s"} ·{" "}
            {filtered.reduce((n, a) => n + a.members.length, 0)} persona
            {filtered.reduce((n, a) => n + a.members.length, 0) === 1 ? "" : "s"}
            {!showAll && filtered.length >= 50 ? " (se muestran los primeros 50 servicios)" : ""}
          </p>
          {filtered.map((account) => {
            const verdes = account.members.filter((m) => m.status !== "debe").length;
            const rojos = account.members.length - verdes;
            const accountNotices = notices.filter((n) => n.accountId === account.id);
            const pendingCount = pending[account.id] ?? 0;
            return (
              <section
                key={account.id}
                className="rounded-2xl border border-card-border bg-card p-4 transition-shadow duration-300 hover:shadow-[0_16px_40px_-28px_rgba(0,0,0,0.45)] sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary font-display text-lg font-bold text-primary-fg">
                      {account.service.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-semibold">{account.service}</h2>
                      <p className="mt-0.5 break-words text-sm text-muted">
                        {account.email} · clave:{" "}
                        {account.passwordError ? (
                          <span className="font-medium text-danger">
                            no se pudo descifrar (revisa CREDENTIALS_SECRET)
                          </span>
                        ) : (
                          <span className="select-all break-all font-medium text-foreground">
                            {account.password}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openEditAccount(account.id)}
                      className="rounded-full border border-card-border px-3 py-1.5 text-xs transition hover:border-accent/40"
                    >
                      Editar correo y clave
                    </button>
                    <button
                      type="button"
                      onClick={() => openAddPerson(account.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg transition hover:brightness-110"
                    >
                      <Plus className="h-3.5 w-3.5" /> Agregar persona
                    </button>
                  </div>
                </div>

                <p className="mt-5 text-xs text-muted">
                  {memberFiltered
                    ? `Personas · ${account.members.length} coinciden con los filtros · ${verdes} en verde · ${rojos} en rojo`
                    : `Personas · ${account.members.length} en total · ${verdes} en verde · ${rojos} en rojo`}
                </p>

                {account.members.length === 0 ? (
                  <div className="mt-2 rounded-xl border border-dashed border-card-border px-4 py-6 text-center text-sm text-muted">
                    {memberFiltered
                      ? "Ninguna persona de este servicio coincide con los filtros."
                      : "Aún no hay personas en este servicio."}
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => openAddPerson(account.id)}
                        className="inline-flex items-center gap-1 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-fg transition hover:brightness-110"
                      >
                        <Plus className="h-3.5 w-3.5" /> Agregar persona
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 overflow-hidden rounded-xl border border-card-border">
                    <div
                      className={cn(
                        "hidden bg-background/60 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted",
                        ROW_GRID,
                      )}
                    >
                      <span>Persona</span>
                      <span>Número telefónico</span>
                      <span>Vence</span>
                      <span>Estado</span>
                      <span />
                    </div>
                    <ul className="divide-y divide-card-border">
                      {account.members.map((m) => (
                        <li
                          key={m.id}
                          className={cn(
                            "flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 lg:px-4",
                            ROW_GRID,
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setFormError(null);
                              setEditMember({ accountId: account.id, member: m });
                            }}
                            title="Editar nombre y número"
                            className="group order-1 flex min-w-0 flex-1 basis-[55%] items-center gap-1.5 text-left lg:order-none lg:basis-auto"
                          >
                            <span className="truncate text-sm font-semibold group-hover:underline">
                              {m.name}
                            </span>
                            {m.amount > 0 ? (
                              <span className="shrink-0 text-xs text-muted">${m.amount}</span>
                            ) : null}
                            <Pencil className="h-3 w-3 shrink-0 text-muted opacity-40 transition lg:opacity-0 lg:group-hover:opacity-70" />
                          </button>

                          <span className="order-3 basis-full text-xs text-muted lg:order-none lg:basis-auto lg:text-sm">
                            {m.phone}
                          </span>

                          <span className="order-2 lg:order-none">
                            <DueRing member={m} onClick={() => openDate(account.id, m, false)} />
                          </span>

                          <span className="order-4 lg:order-none">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusClass[m.status]}`}
                            >
                              {memberStatusLabel[m.status]}
                            </span>
                          </span>

                          <div className="order-5 ml-auto flex items-center gap-2 lg:order-none lg:ml-0 lg:justify-end">
                            {m.status === "debe" ? (
                              <button
                                type="button"
                                onClick={() => openDate(account.id, m, true)}
                                className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg transition hover:brightness-110"
                              >
                                Renovar
                              </button>
                            ) : null}
                            {confirmDeleteId === m.id ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-danger/40 py-1 pl-3 pr-1 text-[11px]">
                                <span className="text-danger">¿Eliminar?</span>
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => void deleteMember(account.id, m)}
                                  className="rounded-full bg-danger px-2.5 py-0.5 font-semibold text-white disabled:opacity-60"
                                >
                                  Sí
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-full border border-card-border px-2.5 py-0.5"
                                >
                                  No
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(m.id)}
                                title="Eliminar"
                                aria-label={`Eliminar a ${m.name}`}
                                className="grid h-9 w-9 place-items-center rounded-lg border border-danger/30 text-danger transition hover:bg-danger/10"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {accountNotices.map((n) => {
                  const c = noticeContent(n);
                  return (
                    <div
                      key={n.id}
                      id={`notice-${n.id}`}
                      className="animate-pop mt-3 flex items-start gap-3 rounded-xl border border-accent/40 bg-accent-soft p-3"
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-accent-fg">
                        <Bell className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">{c.title}</p>
                        <p className="mt-0.5 text-sm leading-relaxed text-muted">{c.text}</p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => runNoticeAction(n)}
                            className="rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-fg transition hover:brightness-110"
                          >
                            {c.action}
                          </button>
                          <button
                            type="button"
                            onClick={() => dismissNotice(n.id)}
                            className="rounded-full border border-card-border bg-background px-3.5 py-1.5 text-xs transition hover:border-accent/40"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => dismissNotice(n.id)}
                        aria-label="Cerrar aviso"
                        className="shrink-0 rounded-full p-1 text-muted transition hover:text-foreground"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}

                <div className="mt-4 flex flex-col gap-2 border-t border-dashed border-card-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-muted">
                    Recuerda: si hiciste algún cambio, modificación o eliminación, envía las
                    credenciales vigentes.
                  </p>
                  <button
                    type="button"
                    onClick={() => openSend(account.id)}
                    className="relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-fg transition hover:brightness-110"
                  >
                    <Send className="h-3.5 w-3.5" /> Enviar notificaciones
                    {pendingCount > 0 ? (
                      <span
                        aria-label={`${pendingCount} cambios pendientes de avisar`}
                        className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold text-white ring-2 ring-card"
                      >
                        {pendingCount}
                      </span>
                    ) : null}
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* CASO 1 · Agregar servicio */}
      <Modal
        open={openCreate}
        onClose={() => setOpenCreate(false)}
        title="Agregar servicio"
        description="Solo necesitas el servicio, el correo y la clave."
      >
        <form onSubmit={createAccount} className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Servicio</span>
            <select
              name="serviceSelect"
              required
              defaultValue="Netflix"
              onChange={(e) => setCustomService(e.target.value === "Otro")}
              className={inputClass}
            >
              {SERVICE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
          {customService ? (
            <input name="serviceOther" required placeholder="Nombre del servicio" className={inputClass} />
          ) : null}
          <input name="email" required type="email" placeholder="Correo" className={inputClass} />
          <input name="password" required placeholder="Clave" className={inputClass} />
          {formError && openCreate ? <p className="text-sm text-danger">{formError}</p> : null}
          <ModalActions>
            <button type="button" onClick={() => setOpenCreate(false)} className={cancelBtn}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={saveBtn}>
              Guardar
            </button>
          </ModalActions>
        </form>
      </Modal>

      {/* CASO 2 · Agregar persona */}
      <Modal
        open={Boolean(addPersonFor)}
        onClose={() => setAddPersonFor(null)}
        title="Agregar persona"
        description={addPersonAccount ? `Se asignará a ${addPersonAccount.service}.` : undefined}
      >
        <form onSubmit={addMember} className="space-y-3">
          <input name="name" required placeholder="Nombre" className={inputClass} />
          <input
            name="phone"
            required
            inputMode="tel"
            placeholder="Número telefónico (58412...)"
            className={inputClass}
          />
          <DatePicker
            name="dueDate"
            label="Fecha de vencimiento"
            defaultValue={addDaysIso(todayIso(), 30)}
          />
          <input
            name="amount"
            type="number"
            step="0.01"
            min="0"
            placeholder="Monto (opcional)"
            className={inputClass}
          />
          {formError && addPersonFor ? <p className="text-sm text-danger">{formError}</p> : null}
          <ModalActions>
            <button type="button" onClick={() => setAddPersonFor(null)} className={cancelBtn}>
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={saveBtn}>
              Guardar
            </button>
          </ModalActions>
        </form>
      </Modal>

      {/* CASO 3 · Editar correo y clave */}
      <Modal
        open={Boolean(editAccount)}
        onClose={() => setEditAccountId(null)}
        title="Editar correo y clave"
        description="Cambia el correo, la clave o ambos. No se envía nada automáticamente."
      >
        {editAccount ? (
          <form onSubmit={saveCredentials} className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Correo</span>
              <input
                name="email"
                type="email"
                required
                defaultValue={editAccount.email}
                className={inputClass}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Clave</span>
              <input
                name="password"
                defaultValue={editAccount.password ?? ""}
                placeholder="Clave"
                className={inputClass}
              />
            </label>
            {formError ? <p className="text-sm text-danger">{formError}</p> : null}
            <ModalActions>
              <button type="button" onClick={() => setEditAccountId(null)} className={cancelBtn}>
                Cancelar
              </button>
              <button type="submit" disabled={saving} className={saveBtn}>
                Guardar
              </button>
            </ModalActions>
          </form>
        ) : null}
      </Modal>

      {/* CASO 4 · Editar persona (nombre y número) */}
      <Modal
        open={Boolean(editMember)}
        onClose={() => setEditMember(null)}
        title="Editar persona"
        description="La fecha de vencimiento se cambia tocando su anillo en la tabla."
      >
        {editMember ? (
          <form onSubmit={saveMember} className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Nombre</span>
              <input
                name="name"
                required
                defaultValue={editMember.member.name}
                className={inputClass}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Número telefónico</span>
              <input
                name="phone"
                required
                inputMode="tel"
                defaultValue={editMember.member.phone}
                className={inputClass}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Monto (opcional)</span>
              <input
                name="amount"
                type="number"
                step="0.01"
                min="0"
                defaultValue={editMember.member.amount > 0 ? editMember.member.amount : ""}
                className={inputClass}
              />
            </label>
            {formError ? <p className="text-sm text-danger">{formError}</p> : null}
            <ModalActions>
              <button type="button" onClick={() => setEditMember(null)} className={cancelBtn}>
                Cancelar
              </button>
              <button type="submit" disabled={saving} className={saveBtn}>
                Guardar
              </button>
            </ModalActions>
          </form>
        ) : null}
      </Modal>

      {/* CASO 7 · Cambiar fecha de vencimiento / Renovar (directo, sin paso intermedio) */}
      <Modal
        open={Boolean(dateTarget)}
        onClose={() => setDateTarget(null)}
        title={dateTarget?.renew ? "Renovar persona" : "Fecha de vencimiento"}
        description={
          dateTarget ? (
            dateTarget.renew ? (
              <>
                Vas a renovar a{" "}
                <span className="font-semibold text-foreground">{dateTarget.member.name}</span>.
                Elige su nueva fecha de vencimiento para que pase a vigente.
              </>
            ) : (
              <>
                Persona:{" "}
                <span className="font-semibold text-foreground">{dateTarget.member.name}</span>
              </>
            )
          ) : undefined
        }
      >
        {dateTarget ? (
          <form onSubmit={saveDueDate} className="space-y-3">
            <DatePicker
              name="dueDate"
              label="Fecha de vencimiento"
              defaultValue={dateTarget.renew ? "" : dateTarget.member.dueDate}
              min={dateTarget.member.status === "debe" ? addDaysIso(todayIso(), 1) : undefined}
              autoOpen
            />
            {formError ? <p className="text-sm text-danger">{formError}</p> : null}
            <ModalActions>
              <button type="button" onClick={() => setDateTarget(null)} className={cancelBtn}>
                Cancelar
              </button>
              <button type="submit" disabled={saving} className={saveBtn}>
                {dateTarget.renew ? "Renovar" : "Guardar"}
              </button>
            </ModalActions>
          </form>
        ) : null}
      </Modal>

      {/* Ventana de envío (todos / persona específica) */}
      {sendAccount ? (
        <SendCredentialsModal
          open={Boolean(sendFor)}
          onClose={() => setSendFor(null)}
          accountId={sendAccount.id}
          service={sendAccount.service}
          members={sendFor?.members ?? sendAccount.members}
          preselectIds={sendFor?.preselect}
          onSent={() => setPending((prev) => ({ ...prev, [sendAccount.id]: 0 }))}
        />
      ) : null}
    </div>
  );
}
