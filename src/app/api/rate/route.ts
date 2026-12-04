import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isRateType } from "@/lib/money";
import { getBusinessRate, getMarketRates } from "@/lib/rates";

/** Tasa elegida por el comercio + valores actuales de cada opción (para la pantalla Cuenta). */
export async function GET() {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const [rate, market] = await Promise.all([getBusinessRate(auth.business), getMarketRates()]);
  return NextResponse.json({
    ok: true,
    rate,
    options: {
      usd_bcv: market.usd_bcv?.value ?? null,
      eur_bcv: market.eur_bcv?.value ?? null,
      binance: market.binance?.value ?? null,
      custom: auth.business.customRate ? Number(auth.business.customRate) : null,
    },
  });
}

/** Cambia el tipo de tasa y, si es personalizada, su valor (Bs por 1 USD). */
export async function PUT(request: Request) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => ({}))) as {
    type?: string;
    customRate?: number | string | null;
  };
  if (!isRateType(body.type)) {
    return NextResponse.json({ ok: false, error: "Tipo de tasa inválido." }, { status: 400 });
  }

  let customRate: number | null = auth.business.customRate ? Number(auth.business.customRate) : null;
  if (body.type === "custom" || body.customRate !== undefined) {
    const raw = String(body.customRate ?? "").trim().replace(",", ".");
    if (raw !== "") {
      const n = Number(raw);
      if (!Number.isFinite(n) || n <= 0 || n > 100_000_000) {
        return NextResponse.json(
          { ok: false, error: "La tasa personalizada debe ser un número mayor a 0." },
          { status: 400 },
        );
      }
      customRate = n;
    } else if (body.type === "custom") {
      return NextResponse.json(
        { ok: false, error: "Escribe el valor de tu tasa personalizada." },
        { status: 400 },
      );
    }
  }
  if (body.type === "custom" && !customRate) {
    return NextResponse.json(
      { ok: false, error: "Escribe el valor de tu tasa personalizada." },
      { status: 400 },
    );
  }

  const business = await prisma.business.update({
    where: { id: auth.business.id },
    data: { rateType: body.type, customRate },
  });

  return NextResponse.json({ ok: true, rate: await getBusinessRate(business) });
}
