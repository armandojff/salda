import type { RateType } from "@prisma/client";

// Utilidades puras (sin base de datos) para tasas y montos: se pueden usar en el cliente.

/** Tipos de tasa USD → Bs que el comercio puede elegir en Cuenta. */
export const RATE_OPTIONS: { id: RateType; label: string; hint: string }[] = [
  { id: "usd_bcv", label: "Dólar BCV", hint: "Tasa oficial del Banco Central" },
  { id: "eur_bcv", label: "Euro BCV", hint: "Euro oficial del Banco Central" },
  { id: "binance", label: "Binance", hint: "USDT en Binance P2P (promedio)" },
  { id: "custom", label: "Personalizada", hint: "Un valor que tú defines" },
];

export function rateLabel(type: RateType | string) {
  return RATE_OPTIONS.find((o) => o.id === type)?.label ?? "Dólar BCV";
}

export function isRateType(value: unknown): value is RateType {
  return RATE_OPTIONS.some((o) => o.id === value);
}

/** USD → Bs con 2 decimales (null si no hay tasa). */
export function usdToBs(usd: number, rate: number | null) {
  if (!rate || !Number.isFinite(usd)) return null;
  return Math.round(usd * rate * 100) / 100;
}

export function formatBs(amount: number) {
  return `Bs ${amount.toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatUsd(amount: number) {
  return `$${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
}

/** "$5 (Bs 4.677,41)" — o solo "$5" si no hay tasa. */
export function formatPrice(usd: number, rate: number | null) {
  const bs = usdToBs(usd, rate);
  return bs === null ? formatUsd(usd) : `${formatUsd(usd)} (${formatBs(bs)})`;
}
