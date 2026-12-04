import type { RateType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { rateLabel } from "@/lib/money";

type MarketCode = "usd_bcv" | "eur_bcv" | "binance";

/** Tiempo antes de volver a consultar las fuentes externas. */
const REFRESH_MS = 30 * 60 * 1000;

const BCV_URL = "https://rates.dolarvzla.com/bcv/current.json";
const BINANCE_URL = "https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search";

async function fetchBcv(): Promise<{ usd_bcv?: number; eur_bcv?: number }> {
  const res = await fetch(BCV_URL, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`BCV HTTP ${res.status}`);
  const data = (await res.json()) as { current?: { usd?: number; eur?: number } };
  const usd = Number(data?.current?.usd);
  const eur = Number(data?.current?.eur);
  return {
    usd_bcv: Number.isFinite(usd) && usd > 0 ? usd : undefined,
    eur_bcv: Number.isFinite(eur) && eur > 0 ? eur : undefined,
  };
}

/** Mediana de los mejores anuncios de USDT en Binance P2P (VES), sin montos exagerados. */
async function fetchBinance(): Promise<number | undefined> {
  const res = await fetch(BINANCE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      fiat: "VES",
      page: 1,
      rows: 10,
      tradeType: "SELL",
      asset: "USDT",
      countries: [],
      proMerchantAds: false,
      shieldMerchantAds: false,
      publisherType: null,
      payTypes: [],
    }),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Binance HTTP ${res.status}`);
  const data = (await res.json()) as { data?: { adv?: { price?: string } }[] };
  const prices = (data.data ?? [])
    .map((d) => Number(d.adv?.price))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  if (!prices.length) return undefined;
  const mid = Math.floor(prices.length / 2);
  return prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
}

let refreshing: Promise<void> | null = null;
/** Evita martillar las fuentes si fallan: reintenta como mucho cada 2 min. */
let lastAttempt = 0;
const RETRY_MS = 2 * 60 * 1000;

async function refreshMarketRates() {
  const [bcv, binance] = await Promise.allSettled([fetchBcv(), fetchBinance()]);
  const found: { code: MarketCode; value: number; source: string }[] = [];
  if (bcv.status === "fulfilled") {
    if (bcv.value.usd_bcv) found.push({ code: "usd_bcv", value: bcv.value.usd_bcv, source: "dolarvzla-bcv" });
    if (bcv.value.eur_bcv) found.push({ code: "eur_bcv", value: bcv.value.eur_bcv, source: "dolarvzla-bcv" });
  }
  if (binance.status === "fulfilled" && binance.value) {
    found.push({ code: "binance", value: binance.value, source: "binance-p2p" });
  }
  for (const r of found) {
    await prisma.exchangeRate.upsert({
      where: { code: r.code },
      create: { code: r.code, value: r.value, source: r.source },
      update: { value: r.value, source: r.source, updatedAt: new Date() },
    });
  }
}

/** Tasas de mercado guardadas; se refrescan si llevan más de 30 min sin actualizar. */
export async function getMarketRates() {
  let rows = await prisma.exchangeRate.findMany();
  const missing = (["usd_bcv", "eur_bcv", "binance"] as const).some(
    (c) => !rows.find((r) => r.code === c),
  );
  const stale = rows.some((r) => Date.now() - r.updatedAt.getTime() > REFRESH_MS);
  if ((missing || stale) && (refreshing || Date.now() - lastAttempt > RETRY_MS)) {
    lastAttempt = Date.now();
    refreshing ??= refreshMarketRates()
      .catch(() => undefined)
      .finally(() => {
        refreshing = null;
      });
    await refreshing;
    rows = await prisma.exchangeRate.findMany();
  }
  const out: Partial<Record<MarketCode, { value: number; updatedAt: Date }>> = {};
  for (const r of rows) {
    out[r.code as MarketCode] = { value: Number(r.value), updatedAt: r.updatedAt };
  }
  return out;
}

export type BusinessRate = {
  type: RateType;
  label: string;
  /** Bs por 1 USD (o por la divisa elegida); null si aún no hay valor disponible. */
  value: number | null;
  updatedAt: string | null;
};

/** Tasa efectiva del comercio: la que eligió en Cuenta. */
export async function getBusinessRate(business: {
  rateType: RateType;
  customRate: { toString(): string } | null;
}): Promise<BusinessRate> {
  const label = rateLabel(business.rateType);
  if (business.rateType === "custom") {
    const v = business.customRate ? Number(business.customRate.toString()) : NaN;
    return { type: "custom", label, value: Number.isFinite(v) && v > 0 ? v : null, updatedAt: null };
  }
  const market = await getMarketRates();
  const hit = market[business.rateType];
  return {
    type: business.rateType,
    label,
    value: hit?.value ?? null,
    updatedAt: hit?.updatedAt.toISOString() ?? null,
  };
}
