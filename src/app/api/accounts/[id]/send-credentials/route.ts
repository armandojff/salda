import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { decryptSecret } from "@/lib/crypto-secret";
import { prisma } from "@/lib/db";
import { readTemplates } from "@/lib/message-templates";
import { buildCredentialsMessage } from "@/lib/notify-credentials";
import { computeMemberStatus } from "@/lib/payment-status";
import { consumeBusinessQuota, releaseBusinessQuota } from "@/lib/wa-quota-db";
import { getActiveWhatsAppProviderLabel, sendWhatsAppMessage } from "@/lib/whatsapp";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Envía el correo y la clave vigentes a UNA persona (1 cupo).
 * Solo personas en verde (vigentes / por vencer). Nunca a rojos.
 */
export async function POST(request: Request, ctx: Ctx) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  if (auth.business.plan !== "streaming") {
    return NextResponse.json({ ok: false, error: "Plan no autorizado." }, { status: 403 });
  }

  const { id } = await ctx.params;
  const body = (await request.json()) as { memberId?: string };
  if (!body.memberId) {
    return NextResponse.json({ ok: false, error: "Falta la persona." }, { status: 400 });
  }

  const account = await prisma.sharedAccount.findFirst({
    where: { id, businessId: auth.business.id },
  });
  if (!account) {
    return NextResponse.json({ ok: false, error: "Servicio no encontrado." }, { status: 404 });
  }

  const member = await prisma.member.findFirst({
    where: { id: body.memberId, accountId: id },
  });
  if (!member) {
    return NextResponse.json({ ok: false, error: "Persona no encontrada." }, { status: 404 });
  }

  if (computeMemberStatus(member.dueDate) === "debe") {
    return NextResponse.json(
      { ok: false, error: "No se envían credenciales a personas en rojo." },
      { status: 409 },
    );
  }

  const consumed = await consumeBusinessQuota(auth.business.id, auth.business.plan, 1);
  if (!consumed.ok) {
    return NextResponse.json(
      { ok: false, error: consumed.error, quota: consumed.quota },
      { status: 402 },
    );
  }

  const result = await sendWhatsAppMessage({
    phone: member.phone,
    message: buildCredentialsMessage(
      member.name,
      account.service,
      account.email,
      decryptSecret(account.passwordEnc),
      readTemplates(auth.business.messageTemplates).credentials,
    ),
  });

  if (!result.ok) {
    await releaseBusinessQuota(auth.business.id, 1);
    return NextResponse.json(
      { ...result, activeProvider: getActiveWhatsAppProviderLabel() },
      { status: 502 },
    );
  }

  await prisma.member.update({
    where: { id: member.id },
    data: { lastNotifiedAt: new Date() },
  });

  return NextResponse.json({
    ...result,
    activeProvider: getActiveWhatsAppProviderLabel(),
    quota: consumed.quota,
  });
}
