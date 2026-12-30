import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { computePaymentStatus } from "@/lib/payment-status";
import { buildExpiringMessage } from "@/lib/notify-credentials";
import { readTemplates } from "@/lib/message-templates";
import { buildPaymentReminderMessage } from "@/lib/whatsapp/message";
import { consumeBusinessQuota, getBusinessQuota } from "@/lib/wa-quota-db";
import {
  getActiveWhatsAppProviderLabel,
  sendWhatsAppMessage,
} from "@/lib/whatsapp";

export async function POST(request: Request) {
  try {
    const auth = await requireBusiness();
    if ("error" in auth) {
      return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
    }

    const body = (await request.json()) as {
      debtorId?: string;
      memberId?: string;
      accountId?: string;
      type?: "payment" | "credentials" | "expiring";
    };

    // Servicios digitales: credenciales y avisos de pago tienen sus propias rutas
    // (/api/accounts/[id]/send-credentials y /api/reminders/send), persona por persona.
    if (body.memberId || body.accountId) {
      return NextResponse.json(
        { ok: false, error: "Usa el módulo de Servicios para enviar a personas." },
        { status: 400 },
      );
    }

    const sends: {
      phone: string;
      message: string;
      markIds?: { debtorId?: string; memberId?: string };
    }[] = [];

    if (body.debtorId) {
      const debtor = await prisma.debtor.findFirst({
        where: { id: body.debtorId, businessId: auth.business.id },
      });
      if (!debtor) {
        return NextResponse.json({ ok: false, error: "Deudor no encontrado." }, { status: 404 });
      }
      const status = computePaymentStatus(debtor.dueDate);
      const due = debtor.dueDate.toISOString().slice(0, 10);
      const amount = Number(debtor.amount);
      const templates = readTemplates(auth.business.messageTemplates);

      if (status === "pronto") {
        sends.push({
          phone: debtor.phone,
          message: buildExpiringMessage(debtor.name, debtor.service, due, amount, templates.soon),
          markIds: { debtorId: debtor.id },
        });
      } else {
        sends.push({
          phone: debtor.phone,
          message: buildPaymentReminderMessage(
            {
              id: debtor.id,
              name: debtor.name,
              phone: debtor.phone,
              service: debtor.service,
              amount,
              dueDate: due,
              status,
            },
            templates.pay,
          ),
          markIds: { debtorId: debtor.id },
        });
      }
    } else {
      return NextResponse.json({ ok: false, error: "Faltan datos para enviar." }, { status: 400 });
    }

    const consumed = await consumeBusinessQuota(
      auth.business.id,
      auth.business.plan,
      sends.length,
    );
    if (!consumed.ok) {
      return NextResponse.json(
        { ok: false, error: consumed.error, quota: consumed.quota },
        { status: 402 },
      );
    }

    const results = [];
    for (const item of sends) {
      const result = await sendWhatsAppMessage({
        phone: item.phone,
        message: item.message,
      });
      if (!result.ok) {
        return NextResponse.json(
          {
            ...result,
            activeProvider: getActiveWhatsAppProviderLabel(),
            quota: consumed.quota,
          },
          { status: 502 },
        );
      }

      if (item.markIds?.debtorId) {
        await prisma.debtor.update({
          where: { id: item.markIds.debtorId },
          data: { lastNotifiedAt: new Date() },
        });
      }
      if (item.markIds?.memberId) {
        await prisma.member.update({
          where: { id: item.markIds.memberId },
          data: { lastNotifiedAt: new Date() },
        });
      }

      results.push(result);
    }

    return NextResponse.json({
      ...results[results.length - 1],
      sentCount: results.length,
      activeProvider: getActiveWhatsAppProviderLabel(),
      quota: consumed.quota,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: "Error interno al enviar WhatsApp." },
      { status: 500 },
    );
  }
}

export async function GET() {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({
      activeProvider: getActiveWhatsAppProviderLabel(),
      authenticated: false,
    });
  }

  const quota = await getBusinessQuota(auth.business.id, auth.business.plan);
  return NextResponse.json({
    activeProvider: getActiveWhatsAppProviderLabel(),
    authenticated: true,
    quota,
  });
}
