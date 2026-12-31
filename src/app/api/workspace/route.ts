import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { daysUntil, isOnTrial } from "@/lib/membership";
import { getPlan } from "@/lib/plans";
import { getBusinessRate } from "@/lib/rates";
import { getBusinessQuota } from "@/lib/wa-quota-db";
import { getSupportWaMeUrl } from "@/lib/support";
import { readWaSendMode } from "@/lib/whatsapp/send-mode";

export async function GET() {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json(
      {
        ok: false,
        authenticated: false,
        error: auth.error,
        code: "code" in auth ? auth.code : undefined,
        supportUrl: getSupportWaMeUrl(),
      },
      { status: auth.status },
    );
  }

  const plan = getPlan(auth.business.plan);
  const quota = await getBusinessQuota(auth.business.id, auth.business.plan);

  return NextResponse.json({
    ok: true,
    authenticated: true,
    planId: auth.business.plan,
    planName: plan.name,
    price: plan.price,
    waLimit: quota.limit,
    waUsed: quota.used,
    waRemaining: quota.remaining,
    month: quota.month,
    waSendMode: readWaSendMode(auth.business.waSendMode),
    rate: await getBusinessRate(auth.business),
    businessName: auth.business.name,
    businessEmail: auth.business.email,
    status: auth.business.status,
    membershipExpiresAt: auth.business.membershipExpiresAt?.toISOString() ?? null,
    onTrial: isOnTrial(auth.business),
    daysLeft: daysUntil(auth.business.membershipExpiresAt),
    activateUrl: getSupportWaMeUrl(
      `Hola Salda, soy ${auth.business.name} (${auth.business.email}). Quiero activar mi plan ${plan.name}.`,
    ),
  });
}

export async function POST() {
  // El plan lo cambia solo el admin maestro tras el pago (no auto-upgrade).
  return NextResponse.json(
    {
      ok: false,
      error:
        "Para cambiar de plan escríbenos por WhatsApp. La activación y el plan los confirma el equipo Salda.",
      supportUrl: getSupportWaMeUrl("Hola Salda, quiero cambiar de plan."),
    },
    { status: 403 },
  );
}
