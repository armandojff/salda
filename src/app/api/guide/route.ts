import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** Cierra la guía de primeros pasos para este comercio. */
export async function POST() {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  await prisma.business.update({
    where: { id: auth.business.id },
    data: { guideDismissedAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}
