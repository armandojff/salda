import { NextResponse } from "next/server";
import { getAppOrigin } from "@/lib/app-url";
import { prisma } from "@/lib/db";
import { sendMail, isMailReady } from "@/lib/mail";
import { issuePasswordReset } from "@/lib/password-reset";
import { assertRateLimit, clientKey, recordFailedAttempt } from "@/lib/rate-limit";
import { passwordResetEmail } from "@/lib/reset-email";

const GENERIC =
  "Si ese correo tiene una cuenta, te enviamos un enlace para elegir una nueva contraseña. Revisa también spam.";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { email?: string };
    const email = body.email?.trim().toLowerCase();

    if (!email || !email.includes("@") || email.length > 180) {
      return NextResponse.json(
        { ok: false, error: "Escribe un correo válido." },
        { status: 400 },
      );
    }

    const key = clientKey(request, email);
    const limited = await assertRateLimit("reset", key);
    if (!limited.ok) {
      return NextResponse.json(
        { ok: false, error: limited.error },
        { status: limited.status },
      );
    }
    await recordFailedAttempt("reset", key);

    if (!isMailReady()) {
      return NextResponse.json(
        { ok: false, error: "El envío de correo no está configurado." },
        { status: 503 },
      );
    }

    const origin = getAppOrigin(request);
    if (!origin) {
      return NextResponse.json(
        { ok: false, error: "Falta APP_URL para armar el enlace." },
        { status: 503 },
      );
    }

    const business = await prisma.business.findUnique({
      where: { email },
      select: { id: true, name: true, email: true },
    });

    if (business) {
      const token = await issuePasswordReset(business.id);
      const url = `${origin}/recuperar/nueva?token=${encodeURIComponent(token)}`;
      const mail = passwordResetEmail({ name: business.name, url });
      const sent = await sendMail({ to: business.email, ...mail });
      if (!sent.ok) {
        console.error("No se envió el correo de recuperación:", sent.error);
      }
    }

    return NextResponse.json({ ok: true, message: GENERIC });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: "No se pudo procesar la solicitud." },
      { status: 500 },
    );
  }
}
