import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isWaSendMode } from "@/lib/whatsapp/send-mode";

/** Guarda si el comercio envía sus avisos de forma automática o manual. */
export async function PUT(request: Request) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => ({}))) as { mode?: unknown } | null;
  if (!isWaSendMode(body?.mode)) {
    return NextResponse.json(
      { ok: false, error: "Elige envío automático o manual." },
      { status: 400 },
    );
  }

  await prisma.business.update({
    where: { id: auth.business.id },
    data: { waSendMode: body.mode },
  });
  return NextResponse.json({ ok: true, mode: body.mode });
}
