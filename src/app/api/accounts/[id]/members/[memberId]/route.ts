import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { computeMemberStatus, todayInVenezuela } from "@/lib/payment-status";
import { validatePhone } from "@/lib/phone";

type Ctx = { params: Promise<{ id: string; memberId: string }> };

async function loadMember(ctx: Ctx, businessId: string) {
  const { id: accountId, memberId } = await ctx.params;
  const account = await prisma.sharedAccount.findFirst({
    where: { id: accountId, businessId },
  });
  if (!account) return { error: "Servicio no encontrado." as const };

  const member = await prisma.member.findFirst({ where: { id: memberId, accountId } });
  if (!member) return { error: "Persona no encontrada." as const };

  return { account, member };
}

/**
 * Edita datos de la persona (nombre / número) o su fecha de vencimiento.
 * `renewed` es true solo cuando la persona pasa de rojo a verde.
 * Se registra un cobro al pasar de rojo a verde, o cuando alguien vigente
 * adelanta su fecha y el comercio lo marca como renovación (`isRenewal`).
 */
export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const found = await loadMember(ctx, auth.business.id);
  if ("error" in found) {
    return NextResponse.json({ ok: false, error: found.error }, { status: 404 });
  }
  const { member } = found;

  const body = (await request.json()) as {
    name?: string;
    phone?: string;
    dueDate?: string;
    isRenewal?: boolean;
  };

  // Fecha de vencimiento (botón propio)
  if (body.dueDate !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)) {
      return NextResponse.json({ ok: false, error: "Fecha inválida." }, { status: 400 });
    }
    const nextDue = new Date(`${body.dueDate}T00:00:00.000Z`);
    if (Number.isNaN(nextDue.getTime())) {
      return NextResponse.json({ ok: false, error: "Fecha inválida." }, { status: 400 });
    }

    const wasRed = computeMemberStatus(member.dueDate) === "debe";
    const nextStatus = computeMemberStatus(nextDue);

    const renewed = wasRed && nextStatus !== "debe";
    const early = !wasRed && body.isRenewal === true && nextDue > member.dueDate;

    const saved = await prisma.$transaction(async (tx) => {
      // La condición sobre la fecha anterior evita cobrar dos veces con un doble envío.
      const { count } = await tx.member.updateMany({
        where: { id: member.id, dueDate: member.dueDate },
        data: { dueDate: nextDue, status: nextStatus },
      });
      if (count === 0) return false;
      if (renewed || early) {
        await tx.renewal.create({
          data: {
            businessId: auth.business.id,
            clientName: member.name,
            service: found.account.service,
            amount: found.account.price,
            paidOn: todayInVenezuela(),
            previousDue: member.dueDate,
            newDue: nextDue,
          },
        });
      }
      return true;
    });
    if (!saved) {
      return NextResponse.json(
        { ok: false, error: "La fecha acaba de cambiar. Recarga e inténtalo de nuevo." },
        { status: 409 },
      );
    }

    return NextResponse.json({
      ok: true,
      renewed,
      stillOverdue: wasRed && nextStatus === "debe",
      member: {
        id: member.id,
        name: member.name,
        dueDate: nextDue.toISOString().slice(0, 10),
        status: nextStatus,
      },
    });
  }

  // Datos básicos (sin fecha)
  const name = body.name?.trim() || member.name;
  if (!name) {
    return NextResponse.json(
      { ok: false, error: "Nombre y número telefónico son obligatorios." },
      { status: 400 },
    );
  }

  let phone = member.phone;
  if (body.phone !== undefined) {
    const phoneCheck = validatePhone(body.phone);
    if (!phoneCheck.ok) {
      return NextResponse.json({ ok: false, error: phoneCheck.error }, { status: 400 });
    }
    phone = phoneCheck.phone;
  }

  const updated = await prisma.member.update({
    where: { id: member.id },
    data: { name, phone },
  });

  return NextResponse.json({
    ok: true,
    renewed: false,
    member: {
      id: updated.id,
      name: updated.name,
      phone: updated.phone,
      amount: Number(found.account.price),
    },
  });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const found = await loadMember(ctx, auth.business.id);
  if ("error" in found) {
    return NextResponse.json({ ok: false, error: found.error }, { status: 404 });
  }

  await prisma.member.delete({ where: { id: found.member.id } });

  return NextResponse.json({
    ok: true,
    removedName: found.member.name,
    accountId: found.account.id,
    service: found.account.service,
  });
}
