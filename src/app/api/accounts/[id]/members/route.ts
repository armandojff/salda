import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { computeMemberStatus } from "@/lib/payment-status";
import { validatePhone } from "@/lib/phone";
import { findCatalogEntry } from "@/lib/service-catalog";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { id: accountId } = await ctx.params;
  const account = await prisma.sharedAccount.findFirst({
    where: { id: accountId, businessId: auth.business.id },
    include: { _count: { select: { members: true } } },
  });
  if (!account) {
    return NextResponse.json({ ok: false, error: "Servicio no encontrado." }, { status: 404 });
  }

  const catalog = await findCatalogEntry(auth.business.id, account.service);
  const maxSeats = catalog?.maxSeats ?? 5;
  if (account._count.members >= maxSeats) {
    return NextResponse.json(
      {
        ok: false,
        error: `Esta cuenta ya está llena (${maxSeats}/${maxSeats} cupos). Agrega otra cuenta o libera un cupo.`,
      },
      { status: 409 },
    );
  }

  const body = (await request.json()) as {
    name?: string;
    phone?: string;
    dueDate?: string;
  };

  const name = body.name?.trim();
  const phoneCheck = validatePhone(body.phone);
  const dueDate = body.dueDate ? new Date(`${body.dueDate}T00:00:00.000Z`) : null;

  if (!name || !dueDate) {
    return NextResponse.json(
      { ok: false, error: "Nombre, teléfono y fecha de vencimiento son obligatorios." },
      { status: 400 },
    );
  }
  if (!phoneCheck.ok) {
    return NextResponse.json({ ok: false, error: phoneCheck.error }, { status: 400 });
  }

  const member = await prisma.member.create({
    data: {
      accountId,
      name,
      phone: phoneCheck.phone,
      amount: account.price,
      dueDate,
      status: computeMemberStatus(dueDate),
    },
  });

  return NextResponse.json({
    ok: true,
    member: {
      ...member,
      amount: Number(account.price),
      dueDate: member.dueDate.toISOString().slice(0, 10),
      status: computeMemberStatus(member.dueDate),
    },
  });
}
