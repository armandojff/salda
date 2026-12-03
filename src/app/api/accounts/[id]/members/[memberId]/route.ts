import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { computeMemberStatus } from "@/lib/payment-status";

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
 * Edita datos de la persona (nombre / número / monto) o su fecha de vencimiento.
 * `renewed` es true solo cuando la persona pasa de rojo a verde.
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
    amount?: number | string | null;
    dueDate?: string;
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

    const updated = await prisma.member.update({
      where: { id: member.id },
      data: { dueDate: nextDue, status: nextStatus },
    });

    return NextResponse.json({
      ok: true,
      renewed: wasRed && nextStatus !== "debe",
      stillOverdue: wasRed && nextStatus === "debe",
      member: {
        id: updated.id,
        name: updated.name,
        dueDate: updated.dueDate.toISOString().slice(0, 10),
        status: nextStatus,
      },
    });
  }

  // Datos básicos (sin fecha)
  const name = body.name?.trim() || member.name;
  const phone = body.phone !== undefined ? body.phone.replace(/\D/g, "") : member.phone;
  if (!name || !phone) {
    return NextResponse.json(
      { ok: false, error: "Nombre y número telefónico son obligatorios." },
      { status: 400 },
    );
  }

  let amount = Number(member.amount);
  if (body.amount !== undefined) {
    const raw = body.amount;
    amount = raw === null || String(raw).trim() === "" ? 0 : Number(raw);
    if (Number.isNaN(amount) || amount < 0) {
      return NextResponse.json({ ok: false, error: "Monto inválido." }, { status: 400 });
    }
  }

  const updated = await prisma.member.update({
    where: { id: member.id },
    data: { name, phone, amount },
  });

  return NextResponse.json({
    ok: true,
    renewed: false,
    member: {
      id: updated.id,
      name: updated.name,
      phone: updated.phone,
      amount: Number(updated.amount),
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
