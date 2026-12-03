import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { decryptSecret, encryptSecret } from "@/lib/crypto-secret";
import { prisma } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Edita correo y/o clave. Nunca envía WhatsApp automáticamente:
 * el dueño decide después desde "Enviar notificaciones".
 */
export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { id } = await ctx.params;
  const existing = await prisma.sharedAccount.findFirst({
    where: { id, businessId: auth.business.id },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Servicio no encontrado." }, { status: 404 });
  }

  const body = (await request.json()) as {
    service?: string;
    email?: string;
    password?: string;
  };

  const nextEmail = body.email?.trim() || existing.email;
  const nextService = body.service?.trim() || existing.service;
  // La clave se muestra en la pantalla de edición: si llega igual a la actual, no cambió.
  let currentPassword: string | null = null;
  try {
    currentPassword = decryptSecret(existing.passwordEnc);
  } catch {
    currentPassword = null;
  }
  const passwordChanged = Boolean(
    body.password && body.password.length > 0 && body.password !== currentPassword,
  );
  const emailChanged = nextEmail !== existing.email;
  const credentialsChanged = passwordChanged || emailChanged;

  const account = await prisma.sharedAccount.update({
    where: { id },
    data: {
      service: nextService,
      email: nextEmail,
      passwordEnc: passwordChanged ? encryptSecret(body.password!) : existing.passwordEnc,
      status: "ok",
    },
  });

  return NextResponse.json({
    ok: true,
    credentialsChanged,
    account: {
      id: account.id,
      service: account.service,
      email: account.email,
      status: account.status,
    },
  });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const { id } = await ctx.params;
  const existing = await prisma.sharedAccount.findFirst({
    where: { id, businessId: auth.business.id },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: "Servicio no encontrado." }, { status: 404 });
  }

  await prisma.sharedAccount.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
