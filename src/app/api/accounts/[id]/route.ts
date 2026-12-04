import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { decryptSecret, encryptSecret } from "@/lib/crypto-secret";
import { prisma } from "@/lib/db";
import { nameKey, parsePrice } from "@/lib/service-catalog";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Edita la cuenta (correo, clave) y, como el nombre y el monto son del servicio,
 * aplica esos dos a todas las cuentas del mismo servicio y a la lista.
 * Nunca envía WhatsApp automáticamente: el dueño decide desde "Enviar notificaciones".
 */
export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  const businessId = auth.business.id;

  const { id } = await ctx.params;
  const existing = await prisma.sharedAccount.findFirst({
    where: { id, businessId },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Servicio no encontrado." }, { status: 404 });
  }

  const body = (await request.json()) as {
    service?: string;
    email?: string;
    password?: string;
    price?: number | string;
  };

  const nextEmail = body.email?.trim() || existing.email;
  const newName = body.service?.trim().slice(0, 60) || existing.service;

  // La clave se muestra en la pantalla de edición: si llega igual a la actual, no cambió.
  let currentPassword: string | null = null;
  try {
    currentPassword = decryptSecret(existing.passwordEnc);
  } catch {
    currentPassword = null;
  }
  const passwordChanged = Boolean(
    body.password && body.password.length > 0 && body.password !== currentPassword,
  );
  const emailChanged = nextEmail !== existing.email;
  const credentialsChanged = passwordChanged || emailChanged;

  const hasPriceInput = body.price !== undefined && String(body.price).trim() !== "";
  const price = parsePrice(body.price);
  if (hasPriceInput && price === null) {
    return NextResponse.json(
      { ok: false, error: "El costo debe ser un número mayor a 0." },
      { status: 400 },
    );
  }

  const oldName = existing.service;
  const oldKey = nameKey(oldName);
  const newKey = nameKey(newName);

  const oldEntry = await prisma.serviceCatalog.findUnique({
    where: { businessId_nameKey: { businessId, nameKey: oldKey } },
  });
  const targetEntry =
    newKey === oldKey
      ? null
      : await prisma.serviceCatalog.findUnique({
          where: { businessId_nameKey: { businessId, nameKey: newKey } },
        });

  // Si el nuevo nombre ya existe en la lista, se usa ese (con su monto guardado).
  const finalName = targetEntry?.name ?? newName;
  const finalPrice = price ?? (targetEntry ? Number(targetEntry.price) : Number(existing.price));

  // Todas las cuentas de este servicio pasan al nombre y monto nuevos.
  await prisma.sharedAccount.updateMany({
    where: { businessId, service: { equals: oldName, mode: "insensitive" } },
    data: { service: finalName, price: finalPrice },
  });

  // Lista de servicios: renombra la entrada, o la une con la que ya existía.
  if (targetEntry) {
    if (oldEntry && oldEntry.id !== targetEntry.id) {
      await prisma.serviceCatalog.delete({ where: { id: oldEntry.id } });
    }
    await prisma.serviceCatalog.update({
      where: { id: targetEntry.id },
      data: { price: finalPrice },
    });
  } else if (oldEntry) {
    await prisma.serviceCatalog.update({
      where: { id: oldEntry.id },
      data: { name: finalName, nameKey: nameKey(finalName), price: finalPrice },
    });
  } else {
    await prisma.serviceCatalog.create({
      data: { businessId, name: finalName, nameKey: nameKey(finalName), price: finalPrice },
    });
  }

  const account = await prisma.sharedAccount.update({
    where: { id },
    data: {
      email: nextEmail,
      passwordEnc: passwordChanged ? encryptSecret(body.password!) : existing.passwordEnc,
      status: "ok",
    },
  });

  return NextResponse.json({
    ok: true,
    credentialsChanged,
    account: {
      id: account.id,
      service: account.service,
      email: account.email,
      price: Number(account.price),
      status: account.status,
    },
  });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { id } = await ctx.params;
  const existing = await prisma.sharedAccount.findFirst({
    where: { id, businessId: auth.business.id },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Servicio no encontrado." }, { status: 404 });
  }

  // El servicio sigue en la lista aunque se borre su última cuenta.
  await prisma.sharedAccount.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
