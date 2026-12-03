import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { evaluateMembership } from "@/lib/membership";

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const businesses = await prisma.business.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      email: true,
      plan: true,
      status: true,
      membershipExpiresAt: true,
      activatedAt: true,
      adminNotes: true,
      createdAt: true,
    },
  });

  return NextResponse.json({
    ok: true,
    businesses: businesses.map((b) => {
      const gate = evaluateMembership(b);
      return {
        ...b,
        membershipExpiresAt: b.membershipExpiresAt?.toISOString() ?? null,
        activatedAt: b.activatedAt?.toISOString() ?? null,
        createdAt: b.createdAt.toISOString(),
        accessOk: gate.ok,
        accessCode: gate.ok ? "active" : gate.code,
      };
    }),
  });
}
