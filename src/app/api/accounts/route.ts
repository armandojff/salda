import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireBusiness } from "@/lib/auth";
import { decryptSecret, encryptSecret } from "@/lib/crypto-secret";
import { prisma } from "@/lib/db";
import { computeMemberStatus, todayInVenezuela } from "@/lib/payment-status";
import {
  ensureCatalogEntry,
  findCatalogEntry,
  listCatalog,
  parsePrice,
  setServicePrice,
} from "@/lib/service-catalog";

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
  // Filtros (todos opcionales y combinables): service, email, person, status (debe,pronto,ok), from, to.
  const url = new URL(request.url);
  const param = (key: string) => (url.searchParams.get(key) || "").trim().slice(0, 80);
  const service = param("service");
  const email = param("email");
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
  const businessId = auth.business.id;
  const withSecrets = url.searchParams.get("secrets") === "1";

  const total = await prisma.sharedAccount.count({ where: { businessId } });
  // Lista de servicios del comercio (nombre + monto), guardada aparte de las cuentas.
  const services = await listCatalog(businessId);
  const serviceNames = services.map((s) => s.name);

  // `all=1` devuelve todos los registros (botón "Ver todos" y dashboard) e ignora los filtros.
  const all = url.searchParams.get("all") === "1";
  const memberFiltered = Boolean(person || statuses.length || from || to);

  // `id` devuelve un servicio completo con todas sus personas (para la ventana de envío),
  // y `keep` mantiene visibles servicios con avisos pendientes aunque dejen de coincidir.
  const id = param("id");
  const keep = (url.searchParams.get("keep") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);

  if (!all && !id && !service && !email && !memberFiltered) {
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

  const memberWhere: Prisma.MemberWhereInput | undefined =
    !all && !id && memberFiltered
      ? {
          AND: [
            ...(person ? [{ name: { contains: person, mode: "insensitive" as const } }] : []),
            ...(from || to
              ? [{ dueDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }]
              : []),
            ...(statuses.length ? [{ OR: statuses.map((s) => statusRanges[s]) }] : []),
          ],
        }
      : undefined;

  const accounts = await prisma.sharedAccount.findMany({
    where: all
      ? { businessId }
      : id
        ? { businessId, id }
        : {
            businessId,
            OR: [
              {
                ...(service ? { service: { equals: service, mode: "insensitive" as const } } : {}),
                ...(email ? { email: { contains: email, mode: "insensitive" as const } } : {}),
                ...(memberWhere ? { members: { some: memberWhere } } : {}),
              },
              ...(keep.length ? [{ id: { in: keep } }] : []),
            ],
          },
    include: {
      members: { where: memberWhere, orderBy: [{ dueDate: "asc" }, { name: "asc" }] },
    },
    orderBy: { service: "asc" },
    take: all ? undefined : 50,
  });

  return NextResponse.json({
    ok: true,
    total,
    serviceNames,
    services,
    accounts: accounts.map((a) => ({
      id: a.id,
      service: a.service,
      email: a.email,
      price: Number(a.price),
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
    })),
  });
}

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
    price?: number | string;
  };

  const businessId = auth.business.id;
  const service = body.service?.trim().slice(0, 60);
  const email = body.email?.trim();
  const password = body.password;

  if (!service || !email || !password) {
    return NextResponse.json(
      { ok: false, error: "Nombre, correo y clave del servicio son obligatorios." },
      { status: 400 },
    );
  }

  const price = parsePrice(body.price);
  const hasPriceInput = body.price !== undefined && String(body.price).trim() !== "";
  if (hasPriceInput && price === null) {
    return NextResponse.json(
      { ok: false, error: "Indica el costo del servicio en dólares (mayor a 0)." },
      { status: 400 },
    );
  }

  // Si el servicio ya está en la lista, toma su nombre y su monto guardado.
  const listed = await findCatalogEntry(businessId, service);
  let name = service;
  let finalPrice: number;
  if (listed) {
    name = listed.name;
    finalPrice = price ?? Number(listed.price);
    // Si cambiaron el monto aquí, se actualiza para todas las cuentas de ese servicio.
    if (price !== null && price !== Number(listed.price)) {
      await setServicePrice(businessId, listed.name, price);
    }
  } else {
    if (price === null) {
      return NextResponse.json(
        { ok: false, error: "Indica el costo del servicio en dólares (mayor a 0)." },
        { status: 400 },
      );
    }
    finalPrice = price;
    await ensureCatalogEntry(businessId, name, finalPrice);
  }

  const account = await prisma.sharedAccount.create({
    data: {
      businessId,
      service: name,
      email,
      passwordEnc: encryptSecret(password),
      price: finalPrice,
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