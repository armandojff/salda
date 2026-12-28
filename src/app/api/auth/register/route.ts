import { NextResponse } from "next/server";
import { createSession, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addMembershipDays } from "@/lib/membership";
import { isPlanId, TRIAL_DAYS } from "@/lib/plans";
import { validatePassword } from "@/lib/password-policy";
import { assertRateLimit, clientKey, recordFailedAttempt } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string;
      email?: string;
      password?: string;
      planId?: string;
    };

    const name = body.name?.trim();
    const email = body.email?.trim().toLowerCase();
    const password = body.password;
    const planId = body.planId && isPlanId(body.planId) ? body.planId : "simple";

    if (!name || !email || !password) {
      return NextResponse.json(
        { ok: false, error: "Datos incompletos." },
        { status: 400 },
      );
    }

    const policy = validatePassword(password);
    if (!policy.ok) {
      return NextResponse.json({ ok: false, error: policy.error }, { status: 400 });
    }

    const key = clientKey(request, email);
    const limited = await assertRateLimit("register", key);
    if (!limited.ok) {
      return NextResponse.json(
        { ok: false, error: limited.error },
        { status: limited.status },
      );
    }

    const exists = await prisma.business.findUnique({ where: { email } });
    if (exists) {
      await recordFailedAttempt("register", key);
      return NextResponse.json(
        { ok: false, error: "Ya existe una cuenta con ese email." },
        { status: 409 },
      );
    }

    // Mes gratis: entra activo de inmediato; al terminar, el admin carga los días pagados.
    const now = new Date();
    const trialEndsAt = addMembershipDays(now, TRIAL_DAYS);
    const business = await prisma.business.create({
      data: {
        name,
        email,
        passwordHash: await hashPassword(password),
        plan: planId,
        status: "active",
        activatedAt: now,
        membershipExpiresAt: trialEndsAt,
        trialEndsAt,
      },
    });

    await createSession({
      businessId: business.id,
      email: business.email,
      plan: business.plan,
    });

    return NextResponse.json({
      ok: true,
      trialEndsAt: trialEndsAt.toISOString(),
      business: {
        id: business.id,
        name: business.name,
        email: business.email,
        plan: business.plan,
        status: business.status,
      },
    });
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : "";
    let hint =
      "No se pudo registrar. Revisa DATABASE_URL en Vercel y que las tablas existan en Neon.";

    if (message.includes("P1001") || message.includes("Can't reach database")) {
      hint =
        "No se pudo conectar a Postgres (P1001). Revisa DATABASE_URL en Vercel y que Neon esté activo.";
    } else if (
      message.includes("P2021") ||
      message.includes("does not exist") ||
      message.includes("relation")
    ) {
      hint =
        "La base conectó, pero faltan tablas. Ejecuta prisma/migrate-security.sql o prisma db push.";
    } else if (!process.env.DATABASE_URL) {
      hint = "Falta DATABASE_URL en las variables de entorno de Vercel.";
    }

    return NextResponse.json({ ok: false, error: hint }, { status: 500 });
  }
}
