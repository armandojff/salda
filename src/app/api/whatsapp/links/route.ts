import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { readTemplates } from "@/lib/message-templates";
import { computePaymentStatus } from "@/lib/payment-status";
import { buildDebtorMessage, buildWaMeUrl } from "@/lib/whatsapp/message";

/**
 * Enlaces de WhatsApp listos para el envío manual del plan Simple.
 * Se preparan antes del toque para que el teléfono abra WhatsApp sin bloquearlo.
 */
export async function GET() {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const templates = readTemplates(auth.business.messageTemplates);
  const debtors = await prisma.debtor.findMany({ where: { businessId: auth.business.id } });
  const links: Record<string, string> = {};
  for (const d of debtors) {
    const status = computePaymentStatus(d.dueDate);
    if (status === "ok") continue;
    links[d.id] = buildWaMeUrl(
      d.phone,
      buildDebtorMessage(
        {
          id: d.id,
          name: d.name,
          phone: d.phone,
          service: d.service,
          amount: Number(d.amount),
          dueDate: d.dueDate.toISOString().slice(0, 10),
          status,
        },
        templates,
      ),
    );
  }
  return NextResponse.json({ ok: true, links });
}
