import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireBusiness } from "@/lib/auth";
import { decryptSecret, encryptSecret } from "@/lib/crypto-secret";
import { prisma } from "@/lib/db";
import { computeMemberStatus, todayInVenezuela } from "@/lib/payment-status";
import { normalizePhone, sanitizePhoneInput } from "@/lib/phone";
import { findCatalogEntry, listCatalog, nameKey } from "@/lib/service-catalog";

/** Descifra la clave; si falla (otro CREDENTIALS_SECRET) lo indica sin romper el listado. */
function revealSecret(passwordEnc: string) {
  try {
    return { password: decryptSecret(passwordEnc) };
  } catch {
    return { passwordError: true };
  }
}

export async function GET(request: Request) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json(
      { ok: false, error: auth.error, code: "code" in auth ? auth.code : undefined },
      { status: auth.status },
    );
  }

  if (auth.business.plan !== "streaming") {
    return NextResponse.json(
      { ok: false, error: "Tu plan actual es Simple. Cambia a Servicios para gestionar servicios compartidos." },
      { status: 403 },
    );
  }

  // Los servicios no se listan todos: solo se devuelven los que coinciden con los filtros.
  // Filtros: service, email, phone, person, status, from, to, hasSeats (cupo libre).
  const url = new URL(request.url);
  const param = (key: string) => (url.searchParams.get(key) || "").trim().slice(0, 80);
  const service = param("service");
  const email = param("email");
  // Teléfono: dígitos; a partir de 3 caracteres. Busca también la forma normalizada (04… → 58…).
  const phoneRaw = sanitizePhoneInput(param("phone"));
  const phoneVariants = new Set<string>();
  if (phoneRaw.length >= 3) {
    phoneVariants.add(phoneRaw);
    const norm = normalizePhone(phoneRaw);
    if (norm.length >= 3) phoneVariants.add(norm);
    if (phoneRaw.startsWith("0") && phoneRaw.length >= 4) phoneVariants.add(phoneRaw.slice(1));
  }
  const phone = phoneVariants.size > 0 ? [...phoneVariants] : [];
  const person = param("person");
  const statuses = param("status")
    .split(",")
    .filter((s): s is "debe" | "pronto" | "ok" => s === "debe" || s === "pronto" || s === "ok");
  const isoDate = (key: string) => {
    const v = param(key);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
    const d = new Date(`${v}T00:00:00.000Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const from = isoDate("from");
  const to = isoDate("to");
  const hasSeats = url.searchParams.get("hasSeats") === "1";
  const businessId = auth.business.id;
  const withSecrets = url.searchParams.get("secrets") === "1";

  const total = await prisma.sharedAccount.count({ where: { businessId } });
  // Lista de servicios del comercio (nombre + monto + cupos).
  const services = await listCatalog(businessId);
  const serviceNames = services.map((s) => s.name);
  const seatsByService = new Map(
    services.map((s) => [nameKey(s.name), s.maxSeats] as const),
  );

  // `all=1` devuelve todos los registros (botón "Ver todos" y dashboard) e ignora los filtros.
  const all = url.searchParams.get("all") === "1";
  const memberFiltered = Boolean(phone.length || person || statuses.length || from || to);

  // `id` devuelve un servicio completo con todas sus personas (para la ventana de envío),
  // y `keep` mantiene visibles servicios con avisos pendientes aunque dejen de coincidir.
  const id = param("id");
  const keep = (url.searchParams.get("keep") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);

  if (!all && !id && !service && !email && !memberFiltered && !hasSeats) {
    return NextResponse.json({ ok: true, total, serviceNames, services, accounts: [] });
  }

  // Estado según el vencimiento (hoy en Venezuela): rojo desde el día que vence,
  // ámbar hasta 3 días antes y verde el resto (igual que `computeMemberStatus`).
  const today = todayInVenezuela();
  const in3 = new Date(today.getTime() + 3 * 86_400_000);
  const statusRanges = {
    debe: { dueDate: { lte: today } },
    pronto: { dueDate: { gt: today, lte: in3 } },
    ok: { dueDate: { gt: in3 } },
  } as const;

  // Teléfono y nombre son filtros separados (sin OR mezclado).
  const memberWhere: Prisma.MemberWhereInput | undefined =
    !all && !id && memberFiltered
      ? {
          AND: [
            ...(phone.length
              ? [{ OR: phone.map((p) => ({ phone: { contains: p } })) }]
              : []),
            ...(person ? [{ name: { contains: person, mode: "insensitive" as const } }] : []),
            ...(from || to
              ? [{ dueDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }]
              : []),
            ...(statuses.length ? [{ OR: statuses.map((s) => statusRanges[s]) }] : []),
          ],
        }
      : undefined;

  // Sin filtros de cuenta/persona, un `{}` dentro de OR no matchea filas en Prisma.
  // Por eso, con solo hasSeats (u otros casos sin service/email/persona) filtramos por businessId.
  const accountFilters: Prisma.SharedAccountWhereInput = {
    ...(service ? { service: { equals: service, mode: "insensitive" as const } } : {}),
    ...(email ? { email: { contains: email, mode: "insensitive" as const } } : {}),
    ...(memberWhere ? { members: { some: memberWhere } } : {}),
  };
  const hasAccountFilters = Boolean(service || email || memberWhere);

  const accounts = await prisma.sharedAccount.findMany({
    where: all
      ? { businessId }
      : id
        ? { businessId, id }
        : keep.length && hasAccountFilters
          ? {
              businessId,
              OR: [accountFilters, { id: { in: keep } }],
            }
          : { businessId, ...accountFilters },
    include: {
      members: { where: memberWhere, orderBy: [{ dueDate: "asc" }, { name: "asc" }] },
      _count: { select: { members: true } },
    },
    orderBy: { service: "asc" },
    // Con filtro de cupos traemos más y recortamos después (el cupo depende del conteo).
    take: all ? undefined : hasSeats ? 200 : 50,
  });

  let mapped = accounts.map((a) => {
    const maxSeats = seatsByService.get(nameKey(a.service)) ?? 5;
    const seatsUsed = a._count.members;
    return {
      id: a.id,
      service: a.service,
      email: a.email,
      price: Number(a.price),
      maxSeats,
      seatsUsed,
      seatsLeft: Math.max(0, maxSeats - seatsUsed),
      hasPassword: Boolean(a.passwordEnc),
      // La clave se guarda cifrada, pero se muestra en texto claro en Servicios (`secrets=1`).
      ...(withSecrets ? revealSecret(a.passwordEnc) : {}),
      status: a.status,
      members: a.members.map((m) => ({
        id: m.id,
        name: m.name,
        phone: m.phone,
        // El monto sale del precio del servicio, no de cada persona.
        amount: Number(a.price),
        dueDate: m.dueDate.toISOString().slice(0, 10),
        status: computeMemberStatus(m.dueDate),
      })),
    };
  });

  if (!all && !id && hasSeats) {
    mapped = mapped.filter((a) => a.seatsLeft > 0).slice(0, 50);
  }

  return NextResponse.json({
    ok: true,
    total,
    serviceNames,
    services,
    accounts: mapped,
  });
}

/** Crea una cuenta (correo + clave) de un servicio base ya existente. */
export async function POST(request: Request) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  if (auth.business.plan !== "streaming") {
    return NextResponse.json(
      { ok: false, error: "Necesitas el plan Servicios." },
      { status: 403 },
    );
  }

  const body = (await request.json()) as {
    service?: string;
    email?: string;
    password?: string;
  };

  const businessId = auth.business.id;
  const service = body.service?.trim().slice(0, 60);
  const email = body.email?.trim();
  const password = body.password;

  if (!service || !email || !password) {
    return NextResponse.json(
      { ok: false, error: "Servicio, correo y clave son obligatorios." },
      { status: 400 },
    );
  }

  // El servicio base debe existir: nombre y precio se gestionan en /api/services.
  const listed = await findCatalogEntry(businessId, service);
  if (!listed) {
    return NextResponse.json(
      {
        ok: false,
        error: "Ese servicio no está en tu lista. Créalo primero con «Crear servicio».",
      },
      { status: 400 },
    );
  }

  const account = await prisma.sharedAccount.create({
    data: {
      businessId,
      service: listed.name,
      email,
      passwordEnc: encryptSecret(password),
      price: listed.price,
      status: "ok",
    },
  });

  return NextResponse.json({
    ok: true,
    account: {
      id: account.id,
      service: account.service,
      email: account.email,
      price: Number(account.price),
      status: account.status,
    },
  });
}