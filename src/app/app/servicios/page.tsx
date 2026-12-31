"use client";

import {
  FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  Copy,
  List,
  ListChecks,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Send,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useWorkspace } from "@/components/app/workspace-provider";
import {
  RotateCredentialsWizard,
  type RotateRun,
} from "@/components/app/rotate-credentials-wizard";
import { SendCredentialsModal } from "@/components/app/send-credentials-modal";
import {
  DatePicker,
  addDaysIso,
  daysFromToday,
  formatLongDate,
  formatShortDate,
  todayIso,
} from "@/components/ui/date-picker";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { Modal, ModalActions, ModalError } from "@/components/ui/modal";
import { PhoneField } from "@/components/ui/phone-field";
import { statusClass, type DebtorStatus } from "@/lib/demo-data";
import { formatPrice, formatBs, formatUsd, usdToBs } from "@/lib/money";
import {
  PHONE_MAX_DIGITS,
  phoneKeyDownGuard,
  sanitizePhoneInput,
  validatePhone,
} from "@/lib/phone";
import { clearServicesIntent, peekServicesIntent } from "@/lib/services-link";
import { cn } from "@/lib/utils";
import { buildWaMeUrl } from "@/lib/whatsapp/message";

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
  /** Costo mensual en USD, igual para todas las personas del servicio. */
  price: number;
  /** Cupos del servicio (catálogo) aplicados a esta cuenta. */
  maxSeats: number;
  seatsUsed: number;
  seatsLeft: number;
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

const NET_ERROR = "No hay conexión. Revisa tu internet e inténtalo de nuevo.";

/** Evita que el teclado del teléfono corrija o ponga mayúscula en correos y claves. */
const plainText = {
  autoComplete: "off",
  autoCapitalize: "none",
  autoCorrect: "off",
  spellCheck: false,
} as const;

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

/** Copia texto al portapapeles y muestra un check breve. */
function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={copied ? "Copiado" : `Copiar ${label}`}
      aria-label={copied ? `${label} copiado` : `Copiar ${label}`}
      onClick={async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        } catch {
          /* sin permiso de clipboard */
        }
      }}
      className={cn(
        "tap-area inline-grid h-7 w-7 shrink-0 place-items-center rounded-lg border transition",
        copied
          ? "border-success/40 bg-success/10 text-success"
          : "border-card-border text-muted hover:border-accent/40 hover:text-foreground",
      )}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

/** Anillo de días (como en las tarjetas): el color marca el estado y el número los días. */
function DueRing({ member, onClick }: { member: Member; onClick: () => void }) {
  const days = daysFromToday(member.dueDate);
  const red = member.status === "debe";
  const pct = red ? 100 : Math.max(6, Math.min(100, (days / 30) * 100));
  const text = days === 0 ? "Hoy" : red ? `−${Math.abs(days)}d` : `${days}d`;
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

/** Casilla del modo selección (la fila completa es la que recibe el clic). */
function SelectBox({ state }: { state: "on" | "off" | "mixed" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border-[1.5px] transition",
        state === "off" ? "border-muted bg-card" : "border-foreground bg-foreground text-background",
      )}
    >
      {state === "on" ? (
        <Check className="h-3 w-3" strokeWidth={3} />
      ) : state === "mixed" ? (
        <span className="h-0.5 w-2 rounded bg-background" />
      ) : null}
    </span>
  );
}

function noticeContent(n: Notice) {
  const who = n.name ? <span className="font-semibold text-foreground">{n.name}</span> : null;
  switch (n.type) {
    case "added":
      return {
        step1: "Persona agregada",
        step2: "Notificar",
        title: "Persona agregada",
        text: (
          <>
            Agregaste a {who}. Recuerda enviarle las credenciales vigentes de esta cuenta.
          </>
        ),
        short: n.name ? `Enviar clave a ${n.name}` : "Enviar credenciales",
        hint: "Tras agregar a la persona",
        action: "Enviar",
      };
    case "credsChanged":
      return {
        step1: "Cuenta actualizada",
        step2: "Notificar",
        title: "Credenciales actualizadas",
        text: (
          <>
            Cambiaste el correo y/o la clave de esta cuenta. Recuerda enviar las nuevas
            credenciales a las personas.
          </>
        ),
        short: "Enviar nuevas credenciales",
        hint: "Correo y/o clave cambiados",
        action: "Enviar",
      };
    case "removed":
      return {
        step1: "Persona eliminada",
        step2: "Cambiar clave",
        title: "Persona eliminada",
        text: (
          <>
            Eliminaste a {who}. Esta persona aún conoce la clave. Recuerda cambiarla para que no
            pueda seguir usando el servicio.
          </>
        ),
        short: "Cambiar la clave",
        hint: n.name ? `Tras eliminar a ${n.name}` : "Tras eliminar a una persona",
        action: "Cambiar ahora",
      };
    case "renewed":
      return {
        step1: "Persona renovada",
        step2: "Notificar",
        title: "Persona renovada",
        text: (
          <>
            Renovaste a {who}. Es posible que mientras estuvo vencido se haya cambiado el correo o
            la clave y no la recibió. Recuerda enviarle las credenciales vigentes.
          </>
        ),
        short: n.name ? `Enviar clave a ${n.name}` : "Enviar credenciales",
        hint: "Tras renovar",
        action: "Enviar",
      };
  }
}

type CatalogService = { id: string; name: string; price: number; maxSeats: number };

/** Costo del servicio en USD con su equivalente en Bs según la tasa elegida en Cuenta. */
function PriceField({
  defaultValue,
  rate,
}: {
  defaultValue?: number;
  rate: number | null;
}) {
  const [value, setValue] = useState(defaultValue ? String(defaultValue) : "");
  const usd = Number(value.replace(",", "."));
  const bs = Number.isFinite(usd) && usd > 0 ? usdToBs(usd, rate) : null;
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">Costo mensual por persona (USD)</span>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">
          $
        </span>
        <input
          name="price"
          required
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^0-9.,]/g, ""))}
          placeholder="5.00"
          className={cn(inputClass, "pl-7")}
        />
      </div>
      <span className="block text-xs text-muted">
        {bs !== null
          ? `≈ ${formatBs(bs)} con tu tasa actual`
          : rate
            ? "Todas las personas de este servicio pagan este monto."
            : "Configura una tasa en Cuenta para ver el equivalente en Bs."}
      </span>
    </label>
  );
}

/** Máximo de personas por cuenta de este servicio (1–50). */
function SeatsField({ defaultValue = 5 }: { defaultValue?: number }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">Cupos por cuenta</span>
      <input
        name="maxSeats"
        type="number"
        inputMode="numeric"
        required
        min={1}
        max={50}
        step={1}
        defaultValue={defaultValue}
        className={inputClass}
      />
      <span className="block text-xs text-muted">
        Cuántas personas caben en cada cuenta de este servicio (ej. Netflix suele ser 5).
      </span>
    </label>
  );
}

export default function ServiciosPage() {
  const { planId, loading: wsLoading, rate } = useWorkspace();
  const rateValue = rate.value;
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
  const [serviceSel, setServiceSel] = useState(""); // "" = todos; si no, nombre del servicio
  /** Nombres de los servicios que creó el usuario (opciones del filtro). */
  const [serviceNames, setServiceNames] = useState<string[]>([]);
  /** Lista de servicios base del comercio (nombre + monto). */
  const [catalog, setCatalog] = useState<CatalogService[]>([]);
  /** Servicio elegido al agregar una cuenta. */
  const [svcChoice, setSvcChoice] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [person, setPerson] = useState("");
  const [statuses, setStatuses] = useState<DebtorStatus[]>([]);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  /** Solo cuentas con al menos un cupo libre. */
  const [onlyFreeSeats, setOnlyFreeSeats] = useState(false);
  /** "Ver todos": lista todos los registros sin filtros. */
  const [showAll, setShowAll] = useState(false);
  const [saving, setSaving] = useState(false);
  /** En el teléfono, los filtros menos usados se despliegan a pedido. */
  const [moreFilters, setMoreFilters] = useState(false);
  const [catalogReady, setCatalogReady] = useState(false);
  const resultsRef = useRef<HTMLDivElement>(null);
  const jumpToResults = useRef(false);

  /** Pestaña activa: catálogo (nombre+precio) o cuentas (operación diaria). */
  const [tab, setTab] = useState<"catalog" | "accounts">("accounts");
  const [openCreateService, setOpenCreateService] = useState(false);
  const [editCatalogId, setEditCatalogId] = useState<string | null>(null);
  /** Confirmación para borrar un servicio base (y todas sus cuentas). */
  const [confirmDeleteCatalog, setConfirmDeleteCatalog] = useState<CatalogService | null>(null);
  const [openCreate, setOpenCreate] = useState(false);
  const [addPersonFor, setAddPersonFor] = useState<string | null>(null);
  const [editAccountId, setEditAccountId] = useState<string | null>(null);
  const [editMember, setEditMember] = useState<{ accountId: string; member: Member } | null>(
    null,
  );
  /** Teléfono válido en modales de persona (validación en vivo). */
  const [phoneOk, setPhoneOk] = useState(false);
  const [dateTarget, setDateTarget] = useState<{
    accountId: string;
    member: Member;
    renew: boolean;
  } | null>(null);
  /** Al adelantar la fecha de alguien vigente: ¿cuenta como cobro o es una corrección? */
  const [pickedDate, setPickedDate] = useState("");
  const [isRenewal, setIsRenewal] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState<{
    accountId: string;
    member: Member;
  } | null>(null);
  /** Abrir chat de WhatsApp (wa.me; no gasta cupo de avisos). */
  const [whatsappChat, setWhatsappChat] = useState<{
    phone: string;
    name: string;
  } | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  /** Aviso que se muestra en el modal paso 2 justo después de guardar un cambio. */
  const [modalNotice, setModalNotice] = useState<Notice | null>(null);
  /** Cuenta cuya campana de pendientes está abierta. */
  const [openPendingId, setOpenPendingId] = useState<string | null>(null);
  const [sendFor, setSendFor] = useState<{
    accountId: string;
    preselect?: string[];
    /** Todas las personas del servicio (cuando la lista en pantalla está filtrada). */
    members?: Member[];
  } | null>(null);
  /** Modo selección para eliminar varias personas de una vez. */
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmBulk, setConfirmBulk] = useState(false);
  /** Recorrido guiado para cambiar claves tras eliminar (la `key` lo reinicia). */
  const [rotateRun, setRotateRun] = useState<(RotateRun & { key: number }) | null>(null);
  const noticeSeq = useRef(0);
  const latestKey = useRef("");
  /** Servicios con aviso pendiente: siguen visibles aunque ya no coincidan con el filtro. */
  const keepIds = useRef<Set<string>>(new Set());

  const serviceName = serviceSel;
  const emailQuery = email.trim();
  const phoneQuery = phone.trim();
  const personName = person.trim();
  const hasFilters = Boolean(
    serviceName ||
      emailQuery ||
      phoneQuery ||
      personName ||
      statuses.length ||
      dateFrom ||
      onlyFreeSeats,
  );
  /** Hay algo que consultar: filtros activos o "Ver todos". */
  const searching = showAll || hasFilters;
  /** Solo se filtra a nivel de persona (el servicio completo no se recorta). */
  const memberFiltered =
    !showAll && Boolean(phoneQuery || personName || statuses.length || dateFrom);
  const typing = Boolean(emailQuery || phoneQuery || personName);
  const searchKey = showAll
    ? "all"
    : JSON.stringify([
        serviceName,
        emailQuery,
        phoneQuery,
        personName,
        [...statuses].sort(),
        dateFrom,
        dateTo,
        onlyFreeSeats,
      ]);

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
        if (emailQuery) params.set("email", emailQuery);
        if (phoneQuery) params.set("phone", phoneQuery);
        if (personName) params.set("person", personName);
        if (statuses.length) params.set("status", statuses.join(","));
        if (dateFrom) {
          params.set("from", dateFrom);
          params.set("to", dateTo || dateFrom);
        }
        if (onlyFreeSeats) params.set("hasSeats", "1");
        if (keepIds.current.size) params.set("keep", [...keepIds.current].join(","));
      }
      const res = await fetch(`/api/accounts?${params.toString()}`);
      const data = (await res.json()) as {
        ok: boolean;
        accounts?: Account[];
        total?: number;
        serviceNames?: string[];
        services?: CatalogService[];
        error?: string;
      };
      if (latestKey.current !== searchKey) return; // llegó tarde: ya hay otra búsqueda
      if (!data.ok) {
        setError(data.error || "No se pudieron cargar los servicios.");
        return;
      }
      setAccounts(data.accounts || []);
      setTotal(data.total ?? null);
      setServiceNames(data.serviceNames ?? []);
      if (data.services) setCatalog(data.services);
      setCatalogReady(true);
      setLoadedKey(searchKey);
    } catch {
      setError(NET_ERROR);
    }
  }, [
    searchKey,
    showAll,
    serviceName,
    emailQuery,
    phoneQuery,
    personName,
    statuses,
    dateFrom,
    dateTo,
    onlyFreeSeats,
  ]);

  const refreshCatalog = useCallback(async () => {
    try {
      const res = await fetch("/api/services");
      const data = (await res.json()) as { ok: boolean; services?: CatalogService[] };
      if (data.ok && data.services) {
        setCatalog(data.services);
        setServiceNames(data.services.map((s) => s.name));
      }
    } catch {
      // Silencioso: el listado principal puede seguir funcionando.
    }
  }, []);

  useEffect(() => {
    if (wsLoading) return;
    if (planId !== "streaming") {
      router.replace("/app/deudores");
      return;
    }
    let cancelled = false;
    fetch("/api/services")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; services?: CatalogService[] } | null) => {
        if (cancelled || !data?.ok || !data.services) return;
        setCatalog(data.services);
        setCatalogReady(true);
        setServiceNames(data.services.map((s) => s.name));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [wsLoading, planId, router]);

  useEffect(() => {
    if (wsLoading) return;
    if (planId !== "streaming") return;
    // Pequeña espera mientras escribe para no consultar en cada tecla.
    const t = setTimeout(() => void load(), typing ? 300 : 0);
    return () => clearTimeout(t);
  }, [wsLoading, planId, load, typing, reloadTick]);

  // Enlaces directos desde Importar y el Dashboard.
  useEffect(() => {
    const intent = peekServicesIntent();
    if (!intent) return;
    const t = setTimeout(() => {
      clearServicesIntent();
      if ("tab" in intent) {
        setTab("catalog");
        return;
      }
      const who = intent.person;
      setTab("accounts");
      setShowAll(false);
      setServiceSel("");
      setEmail("");
      setPhone("");
      setStatuses([]);
      setDateFrom("");
      setDateTo("");
      setOnlyFreeSeats(false);
      jumpToResults.current = true;
      setPerson(who);
    }, 0);
    return () => clearTimeout(t);
  }, []);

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

  // En el teléfono los resultados quedan debajo de los filtros: se llevan a la vista.
  useEffect(() => {
    if (!resultsReady || !searching || !jumpToResults.current) return;
    jumpToResults.current = false;
    if (window.matchMedia("(max-width: 767px)").matches) {
      resultsRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }, [resultsReady, searching]);

  /** Cuentas ordenadas por servicio y luego correo (Diseño 3: lista plana con pastilla). */
  const sortedAccounts = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const byService = a.service.localeCompare(b.service, "es", { sensitivity: "base" });
      if (byService !== 0) return byService;
      return a.email.localeCompare(b.email, "es", { sensitivity: "base" });
    });
  }, [filtered]);

  const serviceCount = useMemo(() => {
    const keys = new Set(filtered.map((a) => a.service.trim().toLowerCase()));
    return keys.size;
  }, [filtered]);

  /** Personas en pantalla; la selección solo cuenta a las visibles (los filtros la recortan). */
  const visibleMembers = useMemo(
    () => sortedAccounts.flatMap((a) => a.members.map((m) => ({ member: m, account: a }))),
    [sortedAccounts],
  );
  const selectedVisible = useMemo(
    () => visibleMembers.filter((x) => selectedIds.has(x.member.id)),
    [visibleMembers, selectedIds],
  );
  const selectedGroups = useMemo(() => {
    const groups = new Map<string, { account: Account; names: string[] }>();
    for (const { member, account } of selectedVisible) {
      const g = groups.get(account.id) ?? { account, names: [] };
      g.names.push(member.name);
      groups.set(account.id, g);
    }
    return [...groups.values()];
  }, [selectedVisible]);

  /**
   * Deja el recordatorio pendiente en la cuenta. Con `openModal` muestra además el paso 2
   * en modal (el de "cambiar clave" lo reemplaza el recorrido guiado).
   */
  function pushNotice(n: Omit<Notice, "id">, openModal = true) {
    const id = ++noticeSeq.current;
    const notice: Notice = { ...n, id };
    setNotices((prev) => [
      // Evita duplicar el mismo tipo de aviso en la misma cuenta.
      ...prev.filter((x) => !(x.accountId === n.accountId && x.type === n.type && x.memberId === n.memberId)),
      notice,
    ]);
    if (openModal) setModalNotice(notice);
  }

  function toggleSelected(ids: string[]) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const all = ids.every((id) => next.has(id));
      for (const id of ids) {
        if (all) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  function exitSelecting() {
    setSelecting(false);
    setSelectedIds(new Set());
    setConfirmBulk(false);
  }

  function startRotate(accountIds: string[], removed: number) {
    setRotateRun({ accountIds, removed, key: ++noticeSeq.current });
  }

  /** Elimina a las personas marcadas y abre el recorrido para cambiar las claves. */
  async function deleteSelected() {
    const ids = selectedVisible.map((x) => x.member.id);
    if (ids.length === 0) return;
    setSaving(true);
    setFormError(null);
    try {
      const res = await fetch("/api/members/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        deleted?: number;
        accounts?: Array<{ id: string; names: string[] }>;
      };
      if (!data.ok || !data.accounts) {
        setFormError(data.error || "No se pudo eliminar.");
        return;
      }
      exitSelecting();
      for (const a of data.accounts) {
        keepIds.current.add(a.id);
        pushNotice(
          {
            type: "removed",
            accountId: a.id,
            name: a.names.length === 1 ? a.names[0] : `${a.names.length} personas`,
          },
          false,
        );
      }
      await load();
      startRotate(
        data.accounts.map((a) => a.id),
        data.deleted ?? ids.length,
      );
    } catch {
      setFormError("Error de red al eliminar.");
    } finally {
      setSaving(false);
    }
  }

  function dismissNotice(id: number) {
    setNotices((prev) => {
      const next = prev.filter((n) => n.id !== id);
      const removed = prev.find((n) => n.id === id);
      if (
        removed &&
        openPendingId === removed.accountId &&
        !next.some((n) => n.accountId === removed.accountId)
      ) {
        setOpenPendingId(null);
      }
      return next;
    });
  }

  function openAddPerson(accountId: string) {
    setFormError(null);
    setPhoneOk(false);
    setAddPersonFor(accountId);
  }

  function openEditAccount(accountId: string) {
    setFormError(null);
    setEditAccountId(accountId);
  }

  function openDate(accountId: string, member: Member, renew: boolean) {
    setFormError(null);
    setPickedDate(member.dueDate);
    setIsRenewal(true);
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
    setModalNotice(null);
    setOpenPendingId(null);
    if (n.type === "removed") {
      startRotate([n.accountId], 0);
    } else {
      // Mantiene el recordatorio pendiente hasta que efectivamente se envíe en el modal.
      openSend(n.accountId, n.memberId ? [n.memberId] : undefined);
    }
  }

  // Cierra el popover de pendientes al hacer clic fuera o pulsar Escape.
  useEffect(() => {
    if (!openPendingId) return;
    function onPointerDown(e: PointerEvent) {
      const t = e.target as Element | null;
      if (t?.closest?.(`[data-pending-pop="${openPendingId}"]`)) return;
      if (t?.closest?.(`[data-pending-bell="${openPendingId}"]`)) return;
      setOpenPendingId(null);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenPendingId(null);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openPendingId]);

  const editCatalog = editCatalogId
    ? catalog.find((s) => s.id === editCatalogId) ?? null
    : null;

  /** Crea un servicio base (solo nombre + precio). */
  async function createService(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const form = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          price: form.get("price"),
          maxSeats: form.get("maxSeats"),
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        service?: CatalogService;
      };
      if (!data.ok || !data.service) {
        setFormError(data.error || "No se pudo crear el servicio.");
        return;
      }
      setOpenCreateService(false);
      await refreshCatalog();
      setSvcChoice(data.service.name);
      setServiceSel(data.service.name);
      setTab("catalog");
    } catch {
      setFormError(NET_ERROR);
    } finally {
      setSaving(false);
    }
  }

  /** Borra el servicio base y todas las cuentas asociadas. */
  async function deleteService() {
    if (!confirmDeleteCatalog) return;
    setSaving(true);
    setFormError(null);
    const doomed = confirmDeleteCatalog;
    try {
      const res = await fetch(`/api/services/${doomed.id}`, { method: "DELETE" });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        deletedAccounts?: number;
      };
      if (!data.ok) {
        setFormError(data.error || "No se pudo eliminar el servicio.");
        return;
      }
      setConfirmDeleteCatalog(null);
      setEditCatalogId(null);
      if (serviceSel.toLowerCase() === doomed.name.toLowerCase()) setServiceSel("");
      if (svcChoice.toLowerCase() === doomed.name.toLowerCase()) setSvcChoice("");
      // Quita de la lista local las cuentas de ese servicio.
      setAccounts((prev) =>
        prev.filter((a) => a.service.trim().toLowerCase() !== doomed.name.trim().toLowerCase()),
      );
      await refreshCatalog();
      setReloadTick((t) => t + 1);
    } catch {
      setFormError(NET_ERROR);
    } finally {
      setSaving(false);
    }
  }

  /** Edita nombre y/o precio del servicio base. */
  async function saveService(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editCatalogId) return;
    setSaving(true);
    setFormError(null);
    const form = new FormData(e.currentTarget);
    const previousName = editCatalog?.name ?? "";
    try {
      const res = await fetch(`/api/services/${editCatalogId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          price: form.get("price"),
          maxSeats: form.get("maxSeats"),
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        service?: CatalogService;
      };
      if (!data.ok || !data.service) {
        setFormError(data.error || "No se pudo guardar el servicio.");
        return;
      }
      setEditCatalogId(null);
      await refreshCatalog();
      if (serviceSel && serviceSel.toLowerCase() === previousName.toLowerCase()) {
        setServiceSel(data.service.name);
      }
      if (svcChoice && svcChoice.toLowerCase() === previousName.toLowerCase()) {
        setSvcChoice(data.service.name);
      }
      setReloadTick((t) => t + 1);
    } catch {
      setFormError(NET_ERROR);
    } finally {
      setSaving(false);
    }
  }

  /** Agrega una cuenta (correo + clave) a un servicio base ya creado. */
  async function createAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const form = new FormData(e.currentTarget);
    const service = String(form.get("service") || "").trim();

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
        setFormError(data.error || "No se pudo agregar la cuenta.");
        return;
      }
      setOpenCreate(false);
      setTab("accounts");
      // Muestra las cuentas del servicio filtrando por su nombre.
      setShowAll(false);
      setEmail("");
      setPhone("");
      setPerson("");
      setStatuses([]);
      setDateFrom("");
      setDateTo("");
      setOnlyFreeSeats(false);
      jumpToResults.current = true;
      setServiceSel(service);
      setReloadTick((t) => t + 1);
    } catch {
      setFormError(NET_ERROR);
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
    const phoneCheck = validatePhone(String(form.get("phone") || ""));
    if (!phoneCheck.ok) {
      setFormError(phoneCheck.error);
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
          phone: phoneCheck.phone,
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
    } catch {
      setFormError(NET_ERROR);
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
        // Si había un recordatorio de cambiar clave tras eliminar, ya se cumplió.
        setNotices((prev) => prev.filter((n) => !(n.accountId === accountId && n.type === "removed")));
        pushNotice({ type: "credsChanged", accountId });
      }
    } catch {
      setFormError(NET_ERROR);
    } finally {
      setSaving(false);
    }
  }

  // CASO 4: editar nombre / número (sin aviso)
  async function saveMember(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editMember) return;
    const form = new FormData(e.currentTarget);
    const phoneCheck = validatePhone(String(form.get("phone") || ""));
    if (!phoneCheck.ok) {
      setFormError(phoneCheck.error);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const res = await fetch(
        `/api/accounts/${editMember.accountId}/members/${editMember.member.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.get("name"),
            phone: phoneCheck.phone,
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
    } catch {
      setFormError(NET_ERROR);
    } finally {
      setSaving(false);
    }
  }

  // CASO 5: eliminar persona (modal de confirmación) → recorrido para cambiar la clave
  async function deleteMember() {
    if (!confirmDelete) return;
    const { accountId, member } = confirmDelete;
    setSaving(true);
    setFormError(null);
    try {
      const res = await fetch(`/api/accounts/${accountId}/members/${member.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { ok: boolean; error?: string; removedName?: string };
      if (!data.ok) {
        setFormError(data.error || "No se pudo eliminar.");
        return;
      }
      setConfirmDelete(null);
      keepIds.current.add(accountId);
      pushNotice({ type: "removed", accountId, name: data.removedName || member.name }, false);
      await load();
      startRotate([accountId], 1);
    } catch {
      setFormError(NET_ERROR);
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
        body: JSON.stringify({
          dueDate: form.get("dueDate"),
          isRenewal: member.status !== "debe" && isRenewal,
        }),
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
    } catch {
      setFormError(NET_ERROR);
    } finally {
      setSaving(false);
    }
  }

  const sendAccount = sendFor ? accountById(sendFor.accountId) : null;
  const editAccount = accountById(editAccountId);
  const addPersonAccount = accountById(addPersonFor);

  function clearFilters() {
    setServiceSel("");
    setEmail("");
    setPhone("");
    setPerson("");
    setStatuses([]);
    setDateFrom("");
    setDateTo("");
    setOnlyFreeSeats(false);
  }

  /** "Ver todos": lista todos los registros sin filtros. */
  function viewAll() {
    clearFilters();
    jumpToResults.current = true;
    setShowAll(true);
  }

  const activeFilterChips: Array<{ key: string; label: string; remove: () => void }> = [];
  if (serviceName) {
    activeFilterChips.push({
      key: "service",
      label: `Servicio: ${serviceName}`,
      remove: () => setServiceSel(""),
    });
  }
  if (emailQuery) {
    activeFilterChips.push({
      key: "email",
      label: `Correo: ${emailQuery}`,
      remove: () => setEmail(""),
    });
  }
  if (phoneQuery) {
    activeFilterChips.push({
      key: "phone",
      label: `Teléfono: ${phoneQuery}`,
      remove: () => setPhone(""),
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
  if (onlyFreeSeats) {
    activeFilterChips.push({
      key: "seats",
      label: "Cupo libre",
      remove: () => setOnlyFreeSeats(false),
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
            {tab === "catalog"
              ? "Define nombre, precio y cupos de cada servicio."
              : "Busca cuentas, gestiona personas y envía credenciales."}
          </p>
        </div>
        {tab === "catalog" ? (
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setOpenCreateService(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" /> Crear servicio
          </button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Link
              href="/app/importar"
              className="inline-flex items-center justify-center rounded-full border border-card-border px-4 py-2.5 text-sm font-semibold hover:border-accent/40"
            >
              Importar lista
            </Link>
            <button
              type="button"
              disabled={!catalogReady}
              title={
                catalog.length === 0
                  ? "Primero crea un servicio"
                  : "Agregar una cuenta (correo y clave)"
              }
              onClick={() => {
                setFormError(null);
                if (catalog.length === 0) {
                  setOpenCreateService(true);
                  return;
                }
                setSvcChoice(
                  catalog.some((s) => s.name === serviceSel) ? serviceSel : (catalog[0]?.name ?? ""),
                );
                setOpenCreate(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition hover:brightness-110 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> Agregar cuenta
            </button>
          </div>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Secciones de servicios"
        className="inline-flex w-full max-w-md rounded-full bg-surface p-1 sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "catalog"}
          onClick={() => setTab("catalog")}
          className={cn(
            "flex-1 rounded-full px-4 py-2 text-sm font-semibold transition sm:flex-none sm:px-5",
            tab === "catalog"
              ? "bg-card text-foreground shadow-sm"
              : "text-muted hover:text-foreground",
          )}
        >
          Catálogo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "accounts"}
          onClick={() => setTab("accounts")}
          className={cn(
            "flex-1 rounded-full px-4 py-2 text-sm font-semibold transition sm:flex-none sm:px-5",
            tab === "accounts"
              ? "bg-card text-foreground shadow-sm"
              : "text-muted hover:text-foreground",
          )}
        >
          Cuentas
        </button>
      </div>

      {tab === "catalog" ? (
      <section className="animate-pop rounded-2xl border border-card-border bg-card p-4 sm:p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold">Mis servicios</h2>
            <p className="text-sm text-muted">
              Nombre, precio y cupos por cuenta. Las cuentas se gestionan en la pestaña Cuentas.
            </p>
          </div>
          <p className="text-xs text-muted">
            {catalog.length} servicio{catalog.length === 1 ? "" : "s"}
          </p>
        </div>

        {catalog.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-card-border px-4 py-6 text-center">
            <p className="text-sm text-muted">
              Aún no tienes servicios. Crea el primero (por ejemplo Netflix a $5) y después agrégale
              cuentas.
            </p>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setOpenCreateService(true);
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-fg transition hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" /> Crear servicio
            </button>
          </div>
        ) : (
          <>
            <ul className="mt-4 divide-y divide-card-border overflow-hidden rounded-xl border border-card-border">
              {catalog.map((s) => {
                const seats = s.maxSeats ?? 5;
                const priceLabel = `${formatPrice(s.price, rateValue)} / persona · ${seats} cupo${seats === 1 ? "" : "s"} por cuenta`;
                const priceCopy = `${s.name}: ${formatPrice(s.price, rateValue)}`;
                return (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary font-display text-sm font-bold text-primary-fg">
                      {s.name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{s.name}</p>
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs text-muted">{priceLabel}</p>
                        <CopyButton value={priceCopy} label="precio" />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        setEditCatalogId(s.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-card-border px-3 py-1.5 text-xs transition hover:border-accent/40"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        setConfirmDeleteCatalog(s);
                      }}
                      title={`Eliminar ${s.name}`}
                      aria-label={`Eliminar ${s.name}`}
                      className="grid h-9 w-9 place-items-center rounded-lg border border-danger/30 text-danger transition hover:bg-danger/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
                );
              })}
            </ul>
            <p className="mt-4 text-sm text-muted">
              ¿Listo para agregar correos y claves?{" "}
              <button
                type="button"
                onClick={() => setTab("accounts")}
                className="font-semibold text-accent underline underline-offset-2"
              >
                Ir a Cuentas
              </button>
            </p>
          </>
        )}
      </section>
      ) : (
      <>
      {!catalogReady ? (
        error ? (
          <p role="alert" className="text-sm text-danger">
            {error}{" "}
            <button type="button" className="underline" onClick={() => setReloadTick((t) => t + 1)}>
              Reintentar
            </button>
          </p>
        ) : (
          <p className="text-sm text-muted">Cargando servicios…</p>
        )
      ) : catalog.length === 0 ? (
        <div className="animate-pop rounded-2xl border border-dashed border-card-border px-4 py-10 text-center">
          <p className="font-display text-lg font-semibold">Primero crea un servicio</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            Define el nombre, el precio y los cupos. Después le agregas cuentas con correo y clave.
          </p>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setOpenCreateService(true);
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" /> Crear servicio
          </button>
        </div>
      ) : (
      <>
      <section
        className="relative animate-pop rounded-2xl border border-card-border bg-card p-4 sm:p-5"
        onKeyDown={(e) => {
          // "Buscar" en el teclado del teléfono lo cierra y muestra los resultados.
          if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
          if (!window.matchMedia("(max-width: 767px)").matches) return;
          e.target.blur();
          if (resultsReady) resultsRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
          else jumpToResults.current = true;
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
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
              }}
              className={inputClass}
            >
              <option value="">Todos los servicios</option>
              {(serviceSel && !serviceNames.includes(serviceSel)
                ? [...serviceNames, serviceSel]
                : serviceNames
              ).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className={cn("min-w-0 space-y-1.5", !moreFilters && !email && "max-sm:hidden")}>
            <label htmlFor="f-email" className={filterLabel}>
              Correo
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="f-email"
                value={email}
                onChange={(e) => {
                  setShowAll(false);
                  setEmail(e.target.value);
                }}
                placeholder="Correo de la cuenta"
                inputMode="email"
                enterKeyHint="search"
                {...plainText}
                className={cn(inputClass, "pl-9", email && "pr-9")}
              />
              {email ? (
                <button
                  type="button"
                  onClick={() => setEmail("")}
                  aria-label="Borrar correo"
                  className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-accent-soft hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          </div>

          <div className={cn("min-w-0 space-y-1.5", !moreFilters && !phone && "max-sm:hidden")}>
            <label htmlFor="f-phone" className={filterLabel}>
              Teléfono
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                id="f-phone"
                value={phone}
                onChange={(e) => {
                  setShowAll(false);
                  setPhone(sanitizePhoneInput(e.target.value));
                }}
                onPaste={(e) => {
                  e.preventDefault();
                  setShowAll(false);
                  setPhone(sanitizePhoneInput(e.clipboardData.getData("text")));
                }}
                onKeyDown={phoneKeyDownGuard}
                placeholder="Ej. 0424… o 57…"
                inputMode="numeric"
                enterKeyHint="search"
                autoComplete="off"
                maxLength={PHONE_MAX_DIGITS}
                className={cn(inputClass, "pl-9 tabular-nums", phone && "pr-9")}
              />
              {phone ? (
                <button
                  type="button"
                  onClick={() => setPhone("")}
                  aria-label="Borrar teléfono"
                  className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-accent-soft hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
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
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                className={cn(inputClass, "pl-9", person && "pr-9")}
              />
              {person ? (
                <button
                  type="button"
                  onClick={() => setPerson("")}
                  aria-label="Borrar nombre"
                  className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-accent-soft hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          </div>

          <div className={cn("min-w-0 space-y-1.5", !moreFilters && !dateFrom && "max-sm:hidden")}>
            <span className={filterLabel}>Vence entre</span>
            <DateRangePicker
              from={dateFrom}
              to={dateTo}
              onChange={(f, t) => {
                jumpToResults.current = Boolean(f);
                setShowAll(false);
                setDateFrom(f);
                setDateTo(t);
              }}
            />
          </div>

          <div className="min-w-0 space-y-1.5 sm:col-span-2">
            <span className={filterLabel}>Estado y cupos</span>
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
              <button
                type="button"
                aria-pressed={onlyFreeSeats}
                onClick={() => {
                  setShowAll(false);
                  setOnlyFreeSeats((v) => !v);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition",
                  onlyFreeSeats
                    ? "border-transparent bg-accent text-accent-fg"
                    : "border-card-border bg-background hover:border-accent/50",
                )}
              >
                Cupo libre
              </button>
            </div>
          </div>

          <button
            type="button"
            aria-expanded={moreFilters}
            onClick={() => setMoreFilters((v) => !v)}
            className="inline-flex items-center gap-1.5 justify-self-start py-1 text-sm font-semibold sm:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" />
            {moreFilters ? "Menos filtros" : "Más filtros: correo, teléfono, fecha"}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-card-border pt-3">
          {showAll ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-3 py-1.5 text-xs font-semibold">
              Mostrando todos los registros
              <button
                type="button"
                onClick={() => setShowAll(false)}
                aria-label="Quitar"
                className="tap-area grid h-4 w-4 place-items-center rounded-full text-muted transition hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ) : (
            activeFilterChips.map((c) => (
              <span
                key={c.key}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft py-1 pl-3 pr-1.5 text-xs font-semibold"
              >
                <span className="truncate">{c.label}</span>
                <button
                  type="button"
                  onClick={c.remove}
                  aria-label={`Quitar ${c.label}`}
                  className="tap-area grid h-5 w-5 shrink-0 place-items-center rounded-full text-muted transition hover:bg-accent hover:text-accent-fg"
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

      <div ref={resultsRef} className="-mb-6 scroll-mt-20" />
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}{" "}
          <button type="button" className="underline" onClick={() => setReloadTick((t) => t + 1)}>
            Reintentar
          </button>
        </p>
      ) : null}

      {!searching ? (
        <div className="rounded-2xl border border-dashed border-card-border px-4 py-10 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent-soft text-accent">
            <Search className="h-5 w-5" />
          </span>
          <p className="mt-3 font-display text-lg font-semibold">Elige un filtro para buscar</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            Filtra por servicio, persona, estado, fecha o cupo libre. Así el módulo carga rápido
            y solo ves lo que necesitas.
            {total === null
              ? ""
              : total === 0
                ? " Aún no tienes cuentas: agrega la primera."
                : ` Tienes ${total} cuenta${total === 1 ? "" : "s"} guardada${total === 1 ? "" : "s"}.`}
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
        error ? null : <p className="text-sm text-muted">Buscando…</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-card-border px-4 py-8 text-center">
          <p className="font-display text-base font-semibold">
            {onlyFreeSeats
              ? "Ninguna cuenta con cupo libre"
              : "No hay resultados con esos filtros"}
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted">
            {onlyFreeSeats
              ? "Todas las cuentas de este filtro están llenas. Crea una cuenta nueva del servicio para seguir agregando personas."
              : "Prueba otros filtros o limpia la búsqueda."}
          </p>
          {onlyFreeSeats ? (
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setSvcChoice(
                  catalog.some((s) => s.name === serviceSel) ? serviceSel : (catalog[0]?.name ?? ""),
                );
                setOpenCreate(true);
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-fg transition hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" /> Agregar cuenta
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="mr-auto text-xs text-muted">
              {serviceCount} servicio{serviceCount === 1 ? "" : "s"} · {filtered.length} cuenta
              {filtered.length === 1 ? "" : "s"} · {visibleMembers.length} persona
              {visibleMembers.length === 1 ? "" : "s"}
              {!showAll && filtered.length >= 50 ? " (se muestran las primeras 50 cuentas)" : ""}
            </p>
            {selecting ? (
              (() => {
                const allIds = visibleMembers.map((x) => x.member.id);
                const owingIds = visibleMembers
                  .filter((x) => x.member.status === "debe")
                  .map((x) => x.member.id);
                const allOn = allIds.length > 0 && selectedVisible.length === allIds.length;
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => toggleSelected(allIds)}
                      className="rounded-full border border-card-border bg-card px-3 py-1.5 text-xs font-semibold transition hover:border-accent/40"
                    >
                      {allOn ? "Quitar selección" : `Seleccionar visibles (${allIds.length})`}
                    </button>
                    <button
                      type="button"
                      disabled={owingIds.length === 0}
                      onClick={() => setSelectedIds(new Set(owingIds))}
                      className="rounded-full border border-danger/40 bg-card px-3 py-1.5 text-xs font-semibold text-danger transition hover:bg-danger/10 disabled:opacity-50"
                    >
                      Solo vencidos ({owingIds.length})
                    </button>
                    <button
                      type="button"
                      onClick={exitSelecting}
                      className="rounded-full px-3 py-1.5 text-xs text-muted transition hover:text-foreground"
                    >
                      Cancelar
                    </button>
                  </>
                );
              })()
            ) : (
              <button
                type="button"
                disabled={visibleMembers.length === 0}
                onClick={() => {
                  setOpenPendingId(null);
                  setSelecting(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-card px-3.5 py-1.5 text-xs font-semibold transition hover:border-accent/40 disabled:opacity-50"
              >
                <ListChecks className="h-3.5 w-3.5" /> Seleccionar
              </button>
            )}
          </div>
          {sortedAccounts.map((account) => {
            const verdes = account.members.filter((m) => m.status !== "debe").length;
            const rojos = account.members.length - verdes;
            const accountNotices = notices.filter((n) => n.accountId === account.id);
            const seatsUsed = account.seatsUsed ?? account.members.length;
            const maxSeats = account.maxSeats ?? 5;
            const seatsLeft = account.seatsLeft ?? Math.max(0, maxSeats - seatsUsed);
            const isFull = seatsLeft <= 0;
            const memberIds = account.members.map((m) => m.id);
            const markedHere = memberIds.filter((id) => selectedIds.has(id)).length;
            return (
              <section
                key={account.id}
                className="rounded-2xl border border-card-border bg-card p-4 transition-shadow duration-300 hover:shadow-[0_16px_40px_-28px_rgba(0,0,0,0.45)] sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    {selecting && memberIds.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => toggleSelected(memberIds)}
                        aria-label={`Marcar a todos los de ${account.email}`}
                        title="Marcar a todos los de esta cuenta"
                        className="-m-1.5 shrink-0 rounded-lg p-1.5 transition hover:bg-surface"
                      >
                        <SelectBox
                          state={
                            markedHere === 0
                              ? "off"
                              : markedHere === memberIds.length
                                ? "on"
                                : "mixed"
                          }
                        />
                      </button>
                    ) : null}
                    <div className="min-w-0">
                      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                          {account.service} · {formatPrice(account.price, rateValue)}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                            isFull
                              ? "bg-danger/10 text-danger"
                              : "bg-accent-soft text-foreground",
                          )}
                        >
                          {isFull
                            ? `Llena · ${seatsUsed}/${maxSeats}`
                            : `${seatsUsed}/${maxSeats} cupos · ${seatsLeft} libre${seatsLeft === 1 ? "" : "s"}`}
                        </span>
                        {selecting && markedHere > 0 ? (
                          <span className="inline-flex items-center rounded-full bg-danger/10 px-2.5 py-0.5 text-[11px] font-semibold text-danger">
                            {markedHere} marcada{markedHere === 1 ? "" : "s"}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex min-w-0 items-start gap-2">
                        <div className="min-w-0">
                          <h3 className="break-words font-display text-base font-semibold">
                            {account.email}
                          </h3>
                          <p className="mt-0.5 break-words text-sm text-muted">
                            clave:{" "}
                            {account.passwordError ? (
                              <span className="font-medium text-danger">
                                no se pudo leer. Toca Editar cuenta y escríbela de nuevo.
                              </span>
                            ) : (
                              <span className="select-all break-all font-medium text-foreground">
                                {account.password}
                              </span>
                            )}
                          </p>
                        </div>
                        {!account.passwordError && account.password ? (
                          <CopyButton
                            value={`correo: ${account.email}\nclave: ${account.password}`}
                            label="correo y clave"
                          />
                        ) : (
                          <CopyButton
                            value={`correo: ${account.email}`}
                            label="correo"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openEditAccount(account.id)}
                      className="rounded-full border border-card-border px-3.5 py-2 text-xs transition hover:border-accent/40 sm:px-3 sm:py-1.5"
                    >
                      Editar cuenta
                    </button>
                    {isFull ? (
                      <span
                        title="Esta cuenta ya no tiene cupos. Crea otra cuenta del mismo servicio."
                        className="inline-flex items-center gap-1 rounded-full border border-card-border px-3 py-1.5 text-xs text-muted"
                      >
                        Cuenta llena
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openAddPerson(account.id)}
                        className="inline-flex items-center gap-1 rounded-full bg-accent px-3.5 py-2 text-xs sm:px-3 sm:py-1.5 font-semibold text-accent-fg transition hover:brightness-110"
                      >
                        <Plus className="h-3.5 w-3.5" /> Agregar persona
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-5 text-xs text-muted">
                  {memberFiltered
                    ? `Personas · ${account.members.length} ${account.members.length === 1 ? "coincide" : "coinciden"} con los filtros · ${verdes} en verde · ${rojos} en rojo`
                    : `Personas · ${account.members.length} en total · ${verdes} en verde · ${rojos} en rojo`}
                </p>

                {account.members.length === 0 ? (
                  <div className="mt-2 rounded-xl border border-dashed border-card-border px-4 py-6 text-center text-sm text-muted">
                    {memberFiltered
                      ? "Ninguna persona de este servicio coincide con los filtros."
                      : "Aún no hay personas en este servicio."}
                    {!isFull ? (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => openAddPerson(account.id)}
                          className="inline-flex items-center gap-1 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-fg transition hover:brightness-110"
                        >
                          <Plus className="h-3.5 w-3.5" /> Agregar persona
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="mt-2 overflow-hidden rounded-xl border border-card-border">
                    <div
                      className={cn(
                        "hidden bg-background/60 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted",
                        ROW_GRID,
                      )}
                    >
                      <span>Teléfono</span>
                      <span>Nombre</span>
                      <span>Vence</span>
                      <span>Estado</span>
                      <span />
                    </div>
                    <ul className="divide-y divide-card-border">
                      {account.members.map((m) => {
                        const marked = selecting && selectedIds.has(m.id);
                        return (
                        <li
                          key={m.id}
                          {...(selecting
                            ? {
                                role: "checkbox",
                                "aria-checked": marked,
                                "aria-label": `${m.name} · ${m.phone}`,
                                tabIndex: 0,
                                onClick: () => toggleSelected([m.id]),
                                onKeyDown: (e: ReactKeyboardEvent<HTMLLIElement>) => {
                                  if (e.key === " " || e.key === "Enter") {
                                    e.preventDefault();
                                    toggleSelected([m.id]);
                                  }
                                },
                              }
                            : {})}
                          className={cn(
                            "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-3 lg:px-4",
                            ROW_GRID,
                            selecting &&
                              "cursor-pointer select-none outline-none transition-colors hover:bg-surface/70 focus-visible:bg-surface",
                            marked && "bg-danger/[0.06] hover:bg-danger/10",
                          )}
                        >
                          {selecting ? (
                            <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-3 self-end lg:col-auto lg:row-auto lg:self-auto">
                              <SelectBox state={marked ? "on" : "off"} />
                              <span className="truncate text-sm font-semibold tabular-nums">
                                {m.phone}
                              </span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setWhatsappChat({ phone: m.phone, name: m.name })}
                              title="Abrir WhatsApp"
                              className="col-start-1 row-start-1 min-w-0 justify-self-start truncate self-end text-left text-sm font-semibold tabular-nums text-accent underline decoration-foreground/25 underline-offset-4 transition hover:decoration-current lg:col-auto lg:row-auto lg:self-auto lg:no-underline lg:hover:underline"
                            >
                              {m.phone}
                            </button>
                          )}

                          <span className="col-start-1 row-start-2 truncate self-start text-sm text-muted lg:col-auto lg:row-auto lg:self-auto">
                            {m.name}
                          </span>

                          <span className={cn("col-start-2 row-span-2 row-start-1 justify-self-end lg:col-auto lg:row-auto lg:row-span-1 lg:justify-self-start", selecting && "pointer-events-none")}>
                            <DueRing member={m} onClick={() => openDate(account.id, m, false)} />
                          </span>

                          <div className="col-span-2 mt-2 flex items-center justify-between gap-2 lg:contents">
                          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 lg:block">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusClass[m.status]}`}
                            >
                              {memberStatusLabel[m.status]}
                            </span>
                            <span className="text-xs text-muted lg:hidden">
                              {formatShortDate(m.dueDate)}
                            </span>
                          </span>

                          {selecting ? (
                            <span className="hidden lg:block" />
                          ) : (
                          <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-0 lg:justify-end">
                            {m.status === "debe" ? (
                              <button
                                type="button"
                                onClick={() => openDate(account.id, m, true)}
                                title="Renovar"
                                aria-label={`Renovar ${m.phone}`}
                                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-accent px-2.5 text-xs font-semibold text-accent-fg transition hover:brightness-110 lg:w-9 lg:px-0"
                              >
                                <RefreshCw className="h-4 w-4" />
                                <span className="lg:hidden">Renovar</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => {
                                setFormError(null);
                                setPhoneOk(validatePhone(m.phone).ok);
                                setEditMember({ accountId: account.id, member: m });
                              }}
                              title="Editar teléfono y nombre"
                              aria-label={`Editar ${m.phone}`}
                              className="grid h-9 w-9 place-items-center rounded-lg border border-card-border text-muted transition hover:border-accent/40 hover:text-foreground"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setFormError(null);
                                setConfirmDelete({ accountId: account.id, member: m });
                              }}
                              title="Eliminar"
                              aria-label={`Eliminar ${m.phone}`}
                              className="grid h-9 w-9 place-items-center rounded-lg border border-danger/30 text-danger transition hover:bg-danger/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          )}
                          </div>
                        </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-dashed border-card-border pt-4">
                  <div className="relative flex min-w-0 items-center gap-2">
                    {accountNotices.length > 0 ? (
                      <>
                        <button
                          type="button"
                          data-pending-bell={account.id}
                          aria-expanded={openPendingId === account.id}
                          aria-haspopup="dialog"
                          aria-label={`${accountNotices.length} pendientes`}
                          onClick={() =>
                            setOpenPendingId((id) => (id === account.id ? null : account.id))
                          }
                          className={cn(
                            "relative grid size-10 shrink-0 place-items-center rounded-xl border transition",
                            openPendingId === account.id
                              ? "border-accent bg-accent-soft text-accent"
                              : "border-card-border bg-background text-foreground hover:border-accent/40",
                          )}
                        >
                          <Bell className="h-4 w-4" />
                          <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold text-white ring-2 ring-card">
                            {accountNotices.length}
                          </span>
                        </button>
                        {openPendingId === account.id ? (
                          <div
                            data-pending-pop={account.id}
                            role="dialog"
                            aria-label="Pendientes de esta cuenta"
                            className="animate-pop absolute bottom-[calc(100%+8px)] left-0 z-30 w-[min(calc(100vw-4.5rem),320px)] rounded-2xl border border-card-border bg-card p-2.5 shadow-[0_18px_50px_-28px_rgba(0,0,0,0.55)]"
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-2 px-1.5">
                              <p className="text-xs font-semibold">
                                Pendientes de esta cuenta
                              </p>
                              <button
                                type="button"
                                onClick={() => setOpenPendingId(null)}
                                aria-label="Cerrar"
                                className="tap-area grid size-6 place-items-center rounded-full text-muted transition hover:bg-surface hover:text-foreground"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <ul className="max-h-64 space-y-1 overflow-y-auto">
                              {accountNotices.map((n) => {
                                const c = noticeContent(n);
                                return (
                                  <li
                                    key={n.id}
                                    className="flex items-start gap-2 rounded-xl border border-transparent px-2 py-2 transition hover:border-card-border hover:bg-surface/70"
                                  >
                                    <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
                                      <Bell className="h-3.5 w-3.5" />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm font-semibold leading-snug">{c.short}</p>
                                      <p className="text-[11px] text-muted">{c.hint}</p>
                                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => runNoticeAction(n)}
                                          className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg transition hover:brightness-110"
                                        >
                                          {c.action}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => dismissNotice(n.id)}
                                          className="rounded-full border border-card-border px-3 py-1.5 text-xs transition hover:border-accent/40"
                                        >
                                          Omitir
                                        </button>
                                      </div>
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        ) : null}
                        <span className="truncate text-xs text-muted">
                          {accountNotices.length} pendiente
                          {accountNotices.length === 1 ? "" : "s"}
                        </span>
                      </>
                    ) : (
                      <p className="text-xs text-muted">
                        Sin pendientes en esta cuenta.
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPendingId(null);
                      openSend(account.id);
                    }}
                    className="relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-semibold text-accent-fg transition hover:brightness-110"
                  >
                    <Send className="h-3.5 w-3.5" /> Enviar notificaciones
                  </button>
                </div>
              </section>
            );
          })}
          {selecting ? (
            <div className="animate-pop sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 md:bottom-4 md:z-30 flex flex-wrap items-center gap-3 rounded-2xl bg-accent px-4 py-3 text-accent-fg shadow-[0_16px_40px_-18px_rgba(0,0,0,0.55)]">
              <div className="mr-auto min-w-0">
                <p className="text-sm font-semibold">
                  {selectedVisible.length
                    ? `${selectedVisible.length} seleccionada${selectedVisible.length === 1 ? "" : "s"}`
                    : "Toca a las personas para marcarlas"}
                </p>
                {selectedVisible.length ? (
                  <p className="text-xs opacity-70">
                    en {selectedGroups.length} cuenta{selectedGroups.length === 1 ? "" : "s"}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={exitSelecting}
                className="rounded-full border border-accent-fg/25 px-3.5 py-1.5 text-xs font-semibold transition hover:bg-accent-fg/10"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={selectedVisible.length === 0}
                onClick={() => {
                  setFormError(null);
                  setConfirmBulk(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-danger px-3.5 py-1.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar{selectedVisible.length ? ` ${selectedVisible.length}` : ""}
              </button>
            </div>
          ) : null}
        </div>
      )}
      </>
      )}
      </>
      )}

      {/* Crear servicio base (nombre + precio + cupos) */}
      <Modal
        open={openCreateService}
        onClose={() => setOpenCreateService(false)}
        title="Crear servicio"
        description="Nombre, precio y cupos por cuenta. Luego podrás agregar cuentas con correo y clave."
      >
        <form onSubmit={createService} className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Nombre del servicio</span>
            <input
              name="name"
              required
              maxLength={60}
              placeholder="Ej. Netflix"
              className={inputClass}
            />
          </label>
          <PriceField rate={rateValue} />
          <SeatsField />
          {formError && openCreateService ? (
            <ModalError>{formError}</ModalError>
          ) : null}
          <ModalActions>
            <button
              type="button"
              onClick={() => setOpenCreateService(false)}
              className={cancelBtn}
            >
              Cancelar
            </button>
            <button type="submit" disabled={saving} className={saveBtn}>
              {saving ? "Creando…" : "Crear"}
            </button>
          </ModalActions>
        </form>
      </Modal>

      {/* Editar servicio base (nombre + precio + cupos) */}
      <Modal
        open={Boolean(editCatalog)}
        onClose={() => setEditCatalogId(null)}
        title="Editar servicio"
        description="El nombre, el precio y los cupos aplican a todas las cuentas de este servicio."
      >
        {editCatalog ? (
          <form key={editCatalog.id} onSubmit={saveService} className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Nombre del servicio</span>
              <input
                name="name"
                required
                maxLength={60}
                defaultValue={editCatalog.name}
                className={inputClass}
              />
            </label>
            <PriceField defaultValue={editCatalog.price} rate={rateValue} />
            <SeatsField defaultValue={editCatalog.maxSeats} />
            {formError && editCatalogId && !confirmDeleteCatalog ? (
              <ModalError>{formError}</ModalError>
            ) : null}
            <ModalActions>
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setConfirmDeleteCatalog(editCatalog);
                  setEditCatalogId(null);
                }}
                aria-label="Eliminar servicio"
                className="inline-flex min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-danger/30 px-4 py-2.5 text-sm text-danger transition hover:bg-danger/10 sm:!px-4"
              >
                <Trash2 className="h-4 w-4" /> <span className="max-sm:hidden">Eliminar</span>
              </button>
              <button
                type="button"
                onClick={() => setEditCatalogId(null)}
                className={cancelBtn}
              >
                Cancelar
              </button>
              <button type="submit" disabled={saving} className={saveBtn}>
                {saving ? "Guardando…" : "Guardar"}
              </button>
            </ModalActions>
          </form>
        ) : null}
      </Modal>

      {/* Confirmar eliminación de servicio base */}
      <Modal
        open={Boolean(confirmDeleteCatalog)}
        onClose={() => {
          if (!saving) setConfirmDeleteCatalog(null);
        }}
        title="Eliminar servicio"
        description={
          confirmDeleteCatalog ? (
            <>
              Vas a eliminar <strong>{confirmDeleteCatalog.name}</strong>. También se borrarán
              todas las cuentas y personas de ese servicio. Esta acción no se puede deshacer.
            </>
          ) : undefined
        }
      >
        {formError && confirmDeleteCatalog ? (
          <ModalError className="mb-3">{formError}</ModalError>
        ) : null}
        <ModalActions>
          <button
            type="button"
            disabled={saving}
            onClick={() => setConfirmDeleteCatalog(null)}
            className={cancelBtn}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void deleteService()}
            className="flex-1 rounded-full bg-danger py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
          >
            {saving ? "Eliminando…" : "Eliminar todo"}
          </button>
        </ModalActions>
      </Modal>

      {/* Agregar cuenta (correo + clave) a un servicio ya creado */}
      <Modal
        open={openCreate}
        onClose={() => setOpenCreate(false)}
        title="Agregar cuenta"
        description="Elige un servicio de tu lista y pon el correo y la clave de esa cuenta."
      >
        <form onSubmit={createAccount} className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Servicio</span>
            <select
              name="service"
              required
              value={svcChoice}
              onChange={(e) => setSvcChoice(e.target.value)}
              className={inputClass}
            >
              <option value="" disabled>
                Elige un servicio…
              </option>
              {catalog.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name} · {formatPrice(s.price, rateValue)}
                </option>
              ))}
            </select>
          </label>
          {svcChoice ? (
            <p className="rounded-xl bg-accent-soft px-3 py-2 text-xs text-foreground">
              Precio:{" "}
              {formatPrice(
                catalog.find((s) => s.name === svcChoice)?.price ?? 0,
                rateValue,
              )}{" "}
              / persona ·{" "}
              {catalog.find((s) => s.name === svcChoice)?.maxSeats ?? 5} cupos por
              cuenta. Para cambiarlo usa «Editar servicio».
            </p>
          ) : null}
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Correo</span>
            <input name="email" required type="email" {...plainText} placeholder="cuenta@correo.com" className={inputClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Clave</span>
            <input name="password" required {...plainText} placeholder="Clave de la cuenta" className={inputClass} />
          </label>
          {formError && openCreate ? <ModalError>{formError}</ModalError> : null}
          <ModalActions>
            <button type="button" onClick={() => setOpenCreate(false)} className={cancelBtn}>
              Cancelar
            </button>
            <button type="submit" disabled={saving || !svcChoice} className={saveBtn}>
              {saving ? "Guardando…" : "Guardar"}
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
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Nombre</span>
            <input name="name" required autoComplete="off" autoCapitalize="words" placeholder="Ej. María Pérez" className={inputClass} />
          </label>
          <PhoneField key={addPersonFor ?? "add"} label="Teléfono" onValidityChange={setPhoneOk} />
          <DatePicker
            name="dueDate"
            label="Fecha de vencimiento"
            defaultValue={addDaysIso(todayIso(), 30)}
          />
          {addPersonAccount ? (
            <p className="rounded-xl bg-accent-soft px-3 py-2 text-xs text-foreground">
              Costo: {formatPrice(addPersonAccount.price, rateValue)} al mes ·{" "}
              {(addPersonAccount.seatsUsed ?? addPersonAccount.members.length) + 1}/
              {addPersonAccount.maxSeats ?? 5} cupos al guardar.
            </p>
          ) : null}
          {formError && addPersonFor ? <ModalError>{formError}</ModalError> : null}
          <ModalActions>
            <button type="button" onClick={() => setAddPersonFor(null)} className={cancelBtn}>
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                saving ||
                !phoneOk ||
                (addPersonAccount
                  ? (addPersonAccount.seatsLeft ??
                      Math.max(
                        0,
                        (addPersonAccount.maxSeats ?? 5) -
                          (addPersonAccount.seatsUsed ?? addPersonAccount.members.length),
                      )) <= 0
                  : false)
              }
              className={saveBtn}
            >
              {saving ? "Guardando…" : "Guardar"}
            </button>
          </ModalActions>
        </form>
      </Modal>

      {/* Editar cuenta: solo correo y clave */}
      <Modal
        open={Boolean(editAccount)}
        onClose={() => setEditAccountId(null)}
        title="Editar cuenta"
        description="Aquí solo cambias el correo y la clave. El nombre y el precio se editan en «Mis servicios»."
      >
        {editAccount ? (
          <form onSubmit={saveCredentials} className="space-y-3">
            <p className="rounded-xl bg-accent-soft px-3 py-2 text-xs text-foreground">
              {editAccount.service} · {formatPrice(editAccount.price, rateValue)} / persona
            </p>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Correo</span>
              <input
                name="email"
                type="email"
                required
                defaultValue={editAccount.email}
                {...plainText}
                className={inputClass}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Clave</span>
              <input
                name="password"
                defaultValue={editAccount.password ?? ""}
                {...plainText}
                placeholder="Clave"
                className={inputClass}
              />
            </label>
            {formError ? <ModalError>{formError}</ModalError> : null}
            <ModalActions>
              <button type="button" onClick={() => setEditAccountId(null)} className={cancelBtn}>
                Cancelar
              </button>
              <button type="submit" disabled={saving} className={saveBtn}>
                {saving ? "Guardando…" : "Guardar"}
              </button>
            </ModalActions>
          </form>
        ) : null}
      </Modal>

      {/* CASO 5 · Confirmar eliminación */}
      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => {
          if (!saving) setConfirmDelete(null);
        }}
        title="Eliminar persona"
        description={
          confirmDelete ? (
            <>
              ¿Seguro que quieres eliminar a{" "}
              <span className="font-semibold text-foreground">{confirmDelete.member.name}</span>?
              Esta persona dejará de estar en la cuenta. Después te recordaremos cambiar la clave.
            </>
          ) : undefined
        }
      >
        {formError && confirmDelete ? <ModalError className="mb-3">{formError}</ModalError> : null}
        <ModalActions>
          <button
            type="button"
            disabled={saving}
            onClick={() => setConfirmDelete(null)}
            className={cancelBtn}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void deleteMember()}
            className="flex-1 rounded-full bg-danger py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
          >
            {saving ? "Eliminando…" : "Eliminar"}
          </button>
        </ModalActions>
      </Modal>

      {/* Eliminar varias personas: resumen por cuenta antes de borrar */}
      <Modal
        open={confirmBulk}
        onClose={() => {
          if (!saving) setConfirmBulk(false);
        }}
        title={`Eliminar ${selectedVisible.length} persona${selectedVisible.length === 1 ? "" : "s"}`}
        description="Se quitarán de sus cuentas y no se puede deshacer."
      >
        <ul className="space-y-2">
          {selectedGroups.map((g) => (
            <li key={g.account.id} className="rounded-xl border border-card-border px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-3 text-sm font-semibold">
                <span className="min-w-0 truncate">
                  {g.account.service} · <span className="font-normal text-muted">{g.account.email}</span>
                </span>
                <span className="shrink-0 text-danger">{g.names.length}</span>
              </div>
              <p className="mt-0.5 text-xs text-muted">{g.names.join(", ")}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 rounded-xl bg-warning/10 px-3 py-2 text-xs leading-relaxed">
          Después te guiamos para cambiar la clave de{" "}
          {selectedGroups.length === 1 ? "esa cuenta" : `esas ${selectedGroups.length} cuentas`} y
          enviarla a quienes siguen, para que los que salieron no sigan entrando.
        </p>
        {formError && confirmBulk ? <ModalError className="mt-3">{formError}</ModalError> : null}
        <ModalActions>
          <button
            type="button"
            disabled={saving}
            onClick={() => setConfirmBulk(false)}
            className={cancelBtn}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving || selectedVisible.length === 0}
            onClick={() => void deleteSelected()}
            className="flex-1 rounded-full bg-danger py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
          >
            {saving ? "Eliminando…" : `Eliminar ${selectedVisible.length}`}
          </button>
        </ModalActions>
      </Modal>

      {/* Tras eliminar: cambiar la clave cuenta por cuenta y enviarla a los vigentes */}
      {rotateRun ? (
        <RotateCredentialsWizard
          key={rotateRun.key}
          run={rotateRun}
          onClose={() => {
            setRotateRun(null);
            void load();
          }}
          onPasswordSaved={(accountId) => {
            keepIds.current.add(accountId);
            setNotices((prev) =>
              prev.filter((n) => !(n.accountId === accountId && n.type === "removed")),
            );
            pushNotice({ type: "credsChanged", accountId }, false);
          }}
          onAllSent={(accountId) => {
            setNotices((prev) =>
              prev.filter((n) => !(n.accountId === accountId && n.type !== "removed")),
            );
          }}
        />
      ) : null}

      {/* Abrir chat de WhatsApp (no gasta cupo de avisos) */}
      <Modal
        open={Boolean(whatsappChat)}
        onClose={() => setWhatsappChat(null)}
        title="Abrir WhatsApp"
        description={
          whatsappChat ? (
            <>
              ¿Quieres abrir el chat con{" "}
              <span className="font-semibold text-foreground tabular-nums">
                {whatsappChat.phone}
              </span>
              {whatsappChat.name ? (
                <>
                  {" "}
                  ({whatsappChat.name})
                </>
              ) : null}
              ? No usa tu cupo de avisos.
            </>
          ) : undefined
        }
      >
        <ModalActions>
          <button
            type="button"
            onClick={() => setWhatsappChat(null)}
            className={cancelBtn}
          >
            Cancelar
          </button>
          <a
            href={whatsappChat ? buildWaMeUrl(whatsappChat.phone) : undefined}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setTimeout(() => setWhatsappChat(null), 300)}
            className="flex-1 rounded-full bg-[#25D366] py-2.5 text-center text-sm font-semibold text-white transition hover:brightness-110"
          >
            Abrir chat
          </a>
        </ModalActions>
      </Modal>

      {/* CASO 4 · Editar persona (nombre y número) */}
      <Modal
        open={Boolean(editMember)}
        onClose={() => setEditMember(null)}
        title="Editar persona"
        description="Actualiza el nombre o el número de esta persona."
      >
        {editMember ? (
          <form onSubmit={saveMember} className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Nombre</span>
              <input
                name="name"
                required
                defaultValue={editMember.member.name}
                autoComplete="off"
                autoCapitalize="words"
                className={inputClass}
              />
            </label>
            <PhoneField
              key={editMember.member.id}
              label="Número telefónico"
              defaultValue={editMember.member.phone}
              onValidityChange={setPhoneOk}
            />
            <button
              type="button"
              onClick={() => {
                const { accountId, member } = editMember;
                setEditMember(null);
                openDate(accountId, member, false);
              }}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-card-border px-3 py-2.5 text-left text-sm transition hover:border-accent/50"
            >
              <span className="text-muted">Vence el {formatLongDate(editMember.member.dueDate)}</span>
              <span className="shrink-0 font-semibold">Cambiar</span>
            </button>
            {formError ? <ModalError>{formError}</ModalError> : null}
            <ModalActions>
              <button type="button" onClick={() => setEditMember(null)} className={cancelBtn}>
                Cancelar
              </button>
              <button type="submit" disabled={saving || !phoneOk} className={saveBtn}>
                {saving ? "Guardando…" : "Guardar"}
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
              onChange={setPickedDate}
            />
            {dateTarget.member.status === "debe" ? (
              <p className="text-sm text-muted">
                Al renovar se suman {formatUsd(dateTarget.member.amount)} a lo cobrado este mes.
              </p>
            ) : pickedDate > dateTarget.member.dueDate ? (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-card-border p-3 text-sm">
                <input
                  type="checkbox"
                  checked={isRenewal}
                  onChange={(e) => setIsRenewal(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                />
                <span>
                  <span className="font-semibold">Es una renovación</span>
                  <span className="block text-muted">
                    {isRenewal
                      ? `Suma ${formatUsd(dateTarget.member.amount)} a lo cobrado este mes. Desmárcala si solo corriges la fecha.`
                      : "Solo se corrige la fecha y no se suma ningún cobro."}
                  </span>
                </span>
              </label>
            ) : null}
            {formError ? <ModalError>{formError}</ModalError> : null}
            <ModalActions>
              <button type="button" onClick={() => setDateTarget(null)} className={cancelBtn}>
                Cancelar
              </button>
              <button type="submit" disabled={saving} className={saveBtn}>
                {saving ? "Guardando…" : dateTarget.renew ? "Renovar" : "Guardar"}
              </button>
            </ModalActions>
          </form>
        ) : null}
      </Modal>

      {/* Paso 2 tras una actualización: aviso en modal para notificar o cambiar clave */}
      {(() => {
        if (!modalNotice) return null;
        const c = noticeContent(modalNotice);
        return (
          <Modal
            open
            onClose={() => setModalNotice(null)}
            title={c.title}
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-2.5 py-1 font-medium text-success">
                  <Check className="h-3.5 w-3.5" /> 1. {c.step1}
                </span>
                <span className="h-px flex-1 bg-card-border" />
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 font-semibold text-foreground">
                  2. {c.step2}
                </span>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-accent/30 bg-accent-soft/60 p-3.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-accent-fg">
                  <Bell className="h-4 w-4" />
                </span>
                <p className="text-sm leading-relaxed text-muted">{c.text}</p>
              </div>

              <p className="text-xs text-muted">
                Si decides hacerlo después, dejaremos un pequeño recordatorio en esta cuenta.
              </p>

              <ModalActions>
                <button
                  type="button"
                  onClick={() => setModalNotice(null)}
                  className={cancelBtn}
                >
                  Más tarde
                </button>
                <button
                  type="button"
                  onClick={() => runNoticeAction(modalNotice)}
                  className={saveBtn}
                >
                  {c.action}
                </button>
              </ModalActions>
            </div>
          </Modal>
        );
      })()}

      {/* Ventana de envío (todos / persona específica) */}
      {sendAccount ? (
        <SendCredentialsModal
          open={Boolean(sendFor)}
          onClose={() => setSendFor(null)}
          accountId={sendAccount.id}
          service={sendAccount.service}
          members={sendFor?.members ?? sendAccount.members}
          preselectIds={sendFor?.preselect}
          onSent={() => {
            // Al enviar, se limpian los pendientes de notificación de esa cuenta
            // (el de "cambiar clave" tras eliminar se mantiene hasta editar la cuenta).
            setNotices((prev) => {
              const next = prev.filter(
                (n) => !(n.accountId === sendAccount.id && n.type !== "removed"),
              );
              if (
                openPendingId === sendAccount.id &&
                !next.some((n) => n.accountId === sendAccount.id)
              ) {
                setOpenPendingId(null);
              }
              return next;
            });
          }}
        />
      ) : null}
    </div>
  );
}
