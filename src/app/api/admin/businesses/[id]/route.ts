import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { addMembershipDays } from "@/lib/membership";
import { isPlanId } from "@/lib/plans";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { id } = await ctx.params;
  const body = (await request.json()) as {
    action?: "activate" | "block" | "extend" | "set_plan";
    days?: number;
    planId?: string;
    notes?: string;
  };

  const existing = await prisma.business.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Comercio no encontrado." }, { status: 404 });
  }

  const days = Math.min(Math.max(body.days ?? 30, 1), 365);
  const now = new Date();

  if (body.action === "activate" || body.action === "extend") {
    // Los días pagados se suman al final de lo vigente (incluido el mes gratis).
    const base =
      existing.membershipExpiresAt && existing.membershipExpiresAt > now
        ? existing.membershipExpiresAt
        : now;

    const business = await prisma.business.update({
      where: { id },
      data: {
        status: "active",
        membershipExpiresAt: addMembershipDays(base, days),
        activatedAt: existing.activatedAt ?? now,
        adminNotes: body.notes?.trim() || existing.adminNotes,
        ...(body.planId && isPlanId(body.planId) ? { plan: body.planId } : {}),
      },
    });

    return NextResponse.json({
      ok: true,
      business: {
        id: business.id,
        status: business.status,
        plan: business.plan,
        membershipExpiresAt: business.membershipExpiresAt?.toISOString() ?? null,
      },
    });
  }

  if (body.action === "block") {
    const business = await prisma.business.update({
      where: { id },
      data: {
        status: "blocked",
        adminNotes: body.notes?.trim() || existing.adminNotes,
      },
    });
    return NextResponse.json({
      ok: true,
      business: { id: business.id, status: business.status },
    });
  }

  if (body.action === "set_plan") {
    if (!body.planId || !isPlanId(body.planId)) {
      return NextResponse.json({ ok: false, error: "Plan inválido." }, { status: 400 });
    }
    const business = await prisma.business.update({
      where: { id },
      data: { plan: body.planId },
    });
    return NextResponse.json({
      ok: true,
      business: { id: business.id, plan: business.plan },
    });
  }

  return NextResponse.json({ ok: false, error: "Acción no válida." }, { status: 400 });
}
