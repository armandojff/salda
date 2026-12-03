import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { REMINDER_HOUR_VET, getTodayReminders } from "@/lib/reminders";
import { getBusinessQuota } from "@/lib/wa-quota-db";

/** Avisos de pago que tocan hoy (solo plan Servicios). */
export async function GET() {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  if (auth.business.plan !== "streaming") {
    return NextResponse.json({ ok: false, error: "Plan no autorizado." }, { status: 403 });
  }

  const { available, reminders } = await getTodayReminders(auth.business.id);
  const quota = await getBusinessQuota(auth.business.id, auth.business.plan);

  return NextResponse.json({
    ok: true,
    available,
    availableFromHour: REMINDER_HOUR_VET,
    reminders,
    quota,
  });
}
