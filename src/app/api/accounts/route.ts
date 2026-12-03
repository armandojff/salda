import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireBusiness } from "@/lib/auth";
import { decryptSecret, encryptSecret } from "@/lib/crypto-secret";
import { prisma } from "@/lib/db";
import { computeMemberStatus, todayInVenezuela } from "@/lib/payment-status";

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
  // Filtros (todos opcionales y combinables): service, person, status (debe,pronto,ok), from, to.
  const url = new URL(request.url);
  const param = (key: string) => (url.searchParams.get(key) || "").trim().slice(0, 80);
  const service = param("service");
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

  if (!all && !id && !service && !memberFiltered) {
    return NextResponse.json({ ok: true, total, accounts: [] });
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
                ...(service ? { service: { contains: service, mode: "insensitive" as const } } : {}),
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
    accounts: accounts.map((a) => ({
      id: a.id,
      service: a.service,
      email: a.email,
      hasPassword: Boolean(a.passwordEnc),
      // La clave se guarda cifrada, pero se muestra en texto claro en Servicios (`secrets=1`).
      ...(withSecrets ? revealSecret(a.passwordEnc) : {}),
      status: a.status,
      members: a.members.map((m) => ({
        id: m.id,
        name: m.name,
        phone: m.phone,
        amount: Number(m.amount),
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
  };

  const service = body.service?.trim();
  const email = body.email?.trim();
  const password = body.password;

  if (!service || !email || !password) {
    return NextResponse.json(
      { ok: false, error: "Servicio, correo y clave son obligatorios." },
      { status: 400 },
    );
  }

  const account = await prisma.sharedAccount.create({
    data: {
      businessId: auth.business.id,
      service,
      email,
      passwordEnc: encryptSecret(password),
      status: "ok",
    },
  });

  return NextResponse.json({
    ok: true,
    account: {
      id: account.id,
      service: account.service,
      email: account.email,
      status: account.status,
    },
  });
}
