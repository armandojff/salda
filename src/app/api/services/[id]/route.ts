import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { nameKey, parseMaxSeats, parsePrice } from "@/lib/service-catalog";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Edita el servicio base (nombre y/o precio).
 * Si cambia el precio, se aplica a todas las cuentas de ese servicio.
 * Si cambia el nombre, renombra las cuentas del grupo (o las une a otro servicio existente).
 */
export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  if (auth.business.plan !== "streaming") {
    return NextResponse.json({ ok: false, error: "Necesitas el plan Servicios." }, { status: 403 });
  }

  const businessId = auth.business.id;
  const { id } = await ctx.params;
  const existing = await prisma.serviceCatalog.findFirst({
    where: { id, businessId },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Servicio no encontrado." }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    price?: number | string;
    maxSeats?: number | string;
  };

  const nextName = body.name?.trim().slice(0, 60) || existing.name;
  if (!nextName) {
    return NextResponse.json({ ok: false, error: "Indica el nombre del servicio." }, { status: 400 });
  }

  const hasPriceInput = body.price !== undefined && String(body.price).trim() !== "";
  const price = parsePrice(body.price);
  if (hasPriceInput && price === null) {
    return NextResponse.json(
      { ok: false, error: "El costo debe ser un número mayor a 0." },
      { status: 400 },
    );
  }
  const nextPrice = price ?? Number(existing.price);

  const hasSeatsInput = body.maxSeats !== undefined && String(body.maxSeats).trim() !== "";
  const seats = parseMaxSeats(body.maxSeats);
  if (hasSeatsInput && seats === null) {
    return NextResponse.json(
      { ok: false, error: "Los cupos por cuenta deben ser un número entre 1 y 50." },
      { status: 400 },
    );
  }
  const nextMaxSeats = seats ?? existing.maxSeats;

  const oldKey = existing.nameKey;
  const newKey = nameKey(nextName);
  const target =
    newKey === oldKey
      ? null
      : await prisma.serviceCatalog.findUnique({
          where: { businessId_nameKey: { businessId, nameKey: newKey } },
        });

  // Si el nuevo nombre ya existe, se une a ese servicio y se borra esta entrada.
  if (target && target.id !== existing.id) {
    await prisma.sharedAccount.updateMany({
      where: { businessId, service: { equals: existing.name, mode: "insensitive" } },
      data: { service: target.name, price: nextPrice },
    });
    await prisma.serviceCatalog.update({
      where: { id: target.id },
      data: { price: nextPrice, maxSeats: nextMaxSeats },
    });
    await prisma.serviceCatalog.delete({ where: { id: existing.id } });

    return NextResponse.json({
      ok: true,
      merged: true,
      service: {
        id: target.id,
        name: target.name,
        price: nextPrice,
        maxSeats: nextMaxSeats,
      },
    });
  }

  await prisma.sharedAccount.updateMany({
    where: { businessId, service: { equals: existing.name, mode: "insensitive" } },
    data: { service: nextName, price: nextPrice },
  });

  const updated = await prisma.serviceCatalog.update({
    where: { id: existing.id },
    data: { name: nextName, nameKey: newKey, price: nextPrice, maxSeats: nextMaxSeats },
  });

  return NextResponse.json({
    ok: true,
    merged: false,
    service: {
      id: updated.id,
      name: updated.name,
      price: Number(updated.price),
      maxSeats: updated.maxSeats,
    },
  });
}

/**
 * Borra el servicio base y todas sus cuentas (las personas se borran en cascada).
 */
export async function DELETE(_request: Request, ctx: Ctx) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  if (auth.business.plan !== "streaming") {
    return NextResponse.json({ ok: false, error: "Necesitas el plan Servicios." }, { status: 403 });
  }

  const businessId = auth.business.id;
  const { id } = await ctx.params;
  const existing = await prisma.serviceCatalog.findFirst({
    where: { id, businessId },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Servicio no encontrado." }, { status: 404 });
  }

  const deleted = await prisma.$transaction(async (tx) => {
    const accounts = await tx.sharedAccount.deleteMany({
      where: {
        businessId,
        service: { equals: existing.name, mode: "insensitive" },
      },
    });
    await tx.serviceCatalog.delete({ where: { id: existing.id } });
    return accounts.count;
  });

  return NextResponse.json({
    ok: true,
    deletedAccounts: deleted,
    name: existing.name,
  });
}
