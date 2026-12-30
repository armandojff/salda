import { NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { validatePassword } from "@/lib/password-policy";
import { findValidReset } from "@/lib/password-reset";
import { assertRateLimit, clientKey, recordFailedAttempt } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { token?: string; password?: string };
    const token = body.token?.trim() ?? "";
    const password = body.password ?? "";

    const key = clientKey(request, "reset-password");
    const limited = await assertRateLimit("reset-password", key);
    if (!limited.ok) {
      return NextResponse.json(
        { ok: false, error: limited.error },
        { status: limited.status },
      );
    }

    const policy = validatePassword(password);
    if (!policy.ok) {
      await recordFailedAttempt("reset-password", key);
      return NextResponse.json({ ok: false, error: policy.error }, { status: 400 });
    }

    const reset = await findValidReset(token);
    if (!reset) {
      await recordFailedAttempt("reset-password", key);
      return NextResponse.json(
        { ok: false, error: "El enlace no es válido o ya venció. Pide uno nuevo." },
        { status: 400 },
      );
    }

    const now = new Date();
    await prisma.$transaction([
      prisma.business.update({
        where: { id: reset.businessId },
        data: {
          passwordHash: await hashPassword(password),
          passwordChangedAt: now,
        },
      }),
      prisma.passwordReset.update({
        where: { id: reset.id },
        data: { usedAt: now },
      }),
      prisma.passwordReset.updateMany({
        where: { businessId: reset.businessId, usedAt: null, id: { not: reset.id } },
        data: { usedAt: now },
      }),
    ]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: "No se pudo cambiar la contraseña." },
      { status: 500 },
    );
  }
}
