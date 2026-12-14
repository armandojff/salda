import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  ensureCatalogEntry,
  findCatalogEntry,
  listCatalog,
  nameKey,
  parseMaxSeats,
  parsePrice,
} from "@/lib/service-catalog";

/** Lista de servicios base del comercio (nombre + precio + cupos), sin cuentas. */
export async function GET() {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  if (auth.business.plan !== "streaming") {
    return NextResponse.json({ ok: false, error: "Necesitas el plan Servicios." }, { status: 403 });
  }

  return NextResponse.json({
    ok: true,
    services: await listCatalog(auth.business.id),
  });
}

/** Crea un servicio base (nombre, precio y cupos por cuenta). No crea cuentas. */
export async function POST(request: Request) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  if (auth.business.plan !== "streaming") {
    return NextResponse.json({ ok: false, error: "Necesitas el plan Servicios." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    price?: number | string;
    maxSeats?: number | string;
  };
  const name = body.name?.trim().slice(0, 60);
  const price = parsePrice(body.price);
  const maxSeats = parseMaxSeats(body.maxSeats);

  if (!name) {
    return NextResponse.json({ ok: false, error: "Indica el nombre del servicio." }, { status: 400 });
  }
  if (price === null) {
    return NextResponse.json(
      { ok: false, error: "Indica el costo del servicio en dólares (mayor a 0)." },
      { status: 400 },
    );
  }
  if (maxSeats === null) {
    return NextResponse.json(
      { ok: false, error: "Indica cuántas personas caben por cuenta (1 a 50)." },
      { status: 400 },
    );
  }

  const existing = await findCatalogEntry(auth.business.id, name);
  if (existing) {
    return NextResponse.json(
      { ok: false, error: `Ya tienes el servicio "${existing.name}" en tu lista.` },
      { status: 409 },
    );
  }

  const entry = await ensureCatalogEntry(auth.business.id, name, price, maxSeats);
  if (
    Number(entry.price) !== price ||
    nameKey(entry.name) !== nameKey(name) ||
    entry.maxSeats !== maxSeats
  ) {
    const updated = await prisma.serviceCatalog.update({
      where: { id: entry.id },
      data: { name, nameKey: nameKey(name), price, maxSeats },
    });
    return NextResponse.json({
      ok: true,
      service: {
        id: updated.id,
        name: updated.name,
        price: Number(updated.price),
        maxSeats: updated.maxSeats,
      },
    });
  }

  return NextResponse.json({
    ok: true,
    service: {
      id: entry.id,
      name: entry.name,
      price: Number(entry.price),
      maxSeats: entry.maxSeats,
    },
  });
}
