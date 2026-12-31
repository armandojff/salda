import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { computePaymentStatus, todayInVenezuela } from "@/lib/payment-status";
import { validatePhone } from "@/lib/phone";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { id } = await ctx.params;
  const existing = await prisma.debtor.findFirst({
    where: { id, businessId: auth.business.id },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "No encontrado." }, { status: 404 });
  }

  const body = (await request.json()) as {
    name?: string;
    phone?: string;
    service?: string;
    amount?: number | string;
    dueDate?: string;
    markPaid?: boolean;
  };

  let dueDate = existing.dueDate;
  if (body.dueDate) {
    dueDate = new Date(`${body.dueDate}T00:00:00.000Z`);
  } else if (body.markPaid) {
    // 31 de enero → 28 (o 29) de febrero, sin saltar a marzo.
    const y = existing.dueDate.getUTCFullYear();
    const m = existing.dueDate.getUTCMonth() + 1;
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    dueDate = new Date(Date.UTC(y, m, Math.min(existing.dueDate.getUTCDate(), last)));
  }

  let phone = existing.phone;
  if (body.phone !== undefined && body.phone.trim() !== "") {
    const phoneCheck = validatePhone(body.phone);
    if (!phoneCheck.ok) {
      return NextResponse.json({ ok: false, error: phoneCheck.error }, { status: 400 });
    }
    phone = phoneCheck.phone;
  }

  const data = {
    name: body.name?.trim() || existing.name,
    phone,
    service: body.service?.trim() || existing.service,
    amount: body.amount !== undefined ? Number(body.amount) : existing.amount,
    dueDate,
    status: computePaymentStatus(dueDate),
  };

  const paid = Boolean(body.markPaid) && !body.dueDate;
  const debtor = paid
    ? await prisma.$transaction(async (tx) => {
        // La condición sobre la fecha anterior evita cobrar dos veces con un doble envío.
        const { count } = await tx.debtor.updateMany({
          where: { id, dueDate: existing.dueDate },
          data,
        });
        if (count === 0) return null;
        const updated = await tx.debtor.findUniqueOrThrow({ where: { id } });
        await tx.renewal.create({
          data: {
            businessId: auth.business.id,
            clientName: updated.name,
            service: updated.service,
            amount: updated.amount,
            paidOn: todayInVenezuela(),
            previousDue: existing.dueDate,
            newDue: dueDate,
          },
        });
        return updated;
      })
    : await prisma.debtor.update({ where: { id }, data });

  if (!debtor) {
    return NextResponse.json(
      { ok: false, error: "Ese pago ya se estaba registrando." },
      { status: 409 },
    );
  }

  return NextResponse.json({
    ok: true,
    debtor: {
      ...debtor,
      amount: Number(debtor.amount),
      dueDate: debtor.dueDate.toISOString().slice(0, 10),
    },
  });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { id } = await ctx.params;
  const existing = await prisma.debtor.findFirst({
    where: { id, businessId: auth.business.id },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "No encontrado." }, { status: 404 });
  }

  await prisma.debtor.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
