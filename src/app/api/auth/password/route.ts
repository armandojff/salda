import { NextResponse } from "next/server";
import { createSession, hashPassword, requireBusiness, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { validatePassword } from "@/lib/password-policy";
import { assertRateLimit, clientKey, recordFailedAttempt } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const auth = await requireBusiness();
    if ("error" in auth) {
      return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
    }

    const body = (await request.json()) as {
      currentPassword?: string;
      newPassword?: string;
    };
    const currentPassword = body.currentPassword ?? "";
    const newPassword = body.newPassword ?? "";

    const key = clientKey(request, auth.business.email);
    const limited = await assertRateLimit("change-password", key);
    if (!limited.ok) {
      return NextResponse.json(
        { ok: false, error: limited.error },
        { status: limited.status },
      );
    }

    if (!(await verifyPassword(currentPassword, auth.business.passwordHash))) {
      await recordFailedAttempt("change-password", key);
      return NextResponse.json(
        { ok: false, error: "La contraseña actual no es correcta." },
        { status: 400 },
      );
    }

    const policy = validatePassword(newPassword);
    if (!policy.ok) {
      return NextResponse.json({ ok: false, error: policy.error }, { status: 400 });
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { ok: false, error: "La nueva contraseña debe ser distinta a la actual." },
        { status: 400 },
      );
    }

    const now = new Date();
    await prisma.business.update({
      where: { id: auth.business.id },
      data: {
        passwordHash: await hashPassword(newPassword),
        passwordChangedAt: now,
      },
    });

    await createSession({
      businessId: auth.business.id,
      email: auth.business.email,
      plan: auth.business.plan,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: "No se pudo cambiar la contraseña." },
      { status: 500 },
    );
  }
}
