import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getTodayReminders } from "@/lib/reminders";
import { consumeBusinessQuota, releaseBusinessQuota } from "@/lib/wa-quota-db";
import {
  getActiveWhatsAppProviderLabel,
  resolveSendMode,
  sendForBusiness,
} from "@/lib/whatsapp";
import { WA_SEND_MODE_CHANGED } from "@/lib/whatsapp/send-mode";

/** Envía un aviso de pago (1 cupo). Cada aviso se registra para no repetirse. */
export async function POST(request: Request) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  if (auth.business.plan !== "streaming") {
    return NextResponse.json({ ok: false, error: "Plan no autorizado." }, { status: 403 });
  }

  const body = (await request.json()) as { memberId?: string; sendMode?: string };
  if (!body.memberId) {
    return NextResponse.json({ ok: false, error: "Falta la persona." }, { status: 400 });
  }
  const sendMode = resolveSendMode(auth.business.waSendMode, body.sendMode);
  if (!sendMode) {
    return NextResponse.json({ ok: false, error: WA_SEND_MODE_CHANGED }, { status: 409 });
  }

  const { available, reminders } = await getTodayReminders(auth.business.id);
  if (!available) {
    return NextResponse.json(
      { ok: false, error: "Los avisos de pago se habilitan desde las 12:00 m." },
      { status: 409 },
    );
  }

  const reminder = reminders.find((r) => r.memberId === body.memberId);
  if (!reminder) {
    return NextResponse.json(
      { ok: false, error: "Esta persona no tiene un aviso de pago pendiente hoy." },
      { status: 404 },
    );
  }
  if (reminder.sent) {
    return NextResponse.json(
      { ok: false, error: "Este aviso ya fue enviado." },
      { status: 409 },
    );
  }

  const forDate = new Date(`${reminder.dueDate}T00:00:00.000Z`);

  // El índice único evita doble envío si hacen doble clic.
  try {
    await prisma.reminderLog.create({
      data: { memberId: reminder.memberId, kind: reminder.kind, forDate },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Este aviso ya fue enviado." },
      { status: 409 },
    );
  }

  const consumed = await consumeBusinessQuota(auth.business.id, auth.business.plan, 1);
  if (!consumed.ok) {
    await prisma.reminderLog.deleteMany({
      where: { memberId: reminder.memberId, kind: reminder.kind, forDate },
    });
    return NextResponse.json(
      { ok: false, error: consumed.error, quota: consumed.quota },
      { status: 402 },
    );
  }

  const result = await sendForBusiness(sendMode, {
    phone: reminder.phone,
    message: reminder.message,
  });

  if (!result.ok) {
    await prisma.reminderLog.deleteMany({
      where: { memberId: reminder.memberId, kind: reminder.kind, forDate },
    });
    await releaseBusinessQuota(auth.business.id, 1);
    return NextResponse.json(
      { ...result, activeProvider: getActiveWhatsAppProviderLabel() },
      { status: 502 },
    );
  }

  return NextResponse.json({
    ...result,
    activeProvider: getActiveWhatsAppProviderLabel(),
    quota: consumed.quota,
  });
}
