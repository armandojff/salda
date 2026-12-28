import { NextResponse } from "next/server";
import { createSession, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { evaluateMembership } from "@/lib/membership";
import { assertRateLimit, clientKey, recordFailedAttempt } from "@/lib/rate-limit";
import { getSupportWaMeUrl } from "@/lib/support";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { email?: string; password?: string };
    const email = body.email?.trim().toLowerCase();
    const password = body.password;

    if (!email || !password) {
      return NextResponse.json(
        { ok: false, error: "Email y contraseña requeridos." },
        { status: 400 },
      );
    }

    const key = clientKey(request, email);
    const limited = await assertRateLimit("login", key);
    if (!limited.ok) {
      return NextResponse.json(
        { ok: false, error: limited.error },
        { status: limited.status },
      );
    }

    const business = await prisma.business.findUnique({ where: { email } });
    if (!business || !(await verifyPassword(password, business.passwordHash))) {
      await recordFailedAttempt("login", key);
      return NextResponse.json(
        { ok: false, error: "Credenciales inválidas." },
        { status: 401 },
      );
    }

    const gate = evaluateMembership(business);
    if (!gate.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: gate.error,
          code: gate.code,
          supportUrl: getSupportWaMeUrl(
            gate.code === "trial_ended" || gate.code === "expired"
              ? `Hola Salda, soy ${business.name} (${business.email}). Quiero activar mi plan.`
              : `Hola Salda, soy ${business.email}. Necesito ayuda con mi cuenta (${gate.code}).`,
          ),
        },
        { status: 403 },
      );
    }

    await createSession({
      businessId: business.id,
      email: business.email,
      plan: business.plan,
    });

    return NextResponse.json({
      ok: true,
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
    return NextResponse.json(
      { ok: false, error: "Error al iniciar sesión. Revisa la base de datos." },
      { status: 500 },
    );
  }
}
