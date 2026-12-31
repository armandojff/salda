// Tipos y utilidades puras del dashboard de cobros (sirven en cliente y servidor).

export type RenewalItem = {
  id: string;
  name: string;
  service: string;
  serviceKey: string;
  amount: number;
  paidOn: string;
};

export type ServiceSummary = {
  key: string;
  name: string;
  collected: number;
  count: number;
  /** Precio unitario si todas las renovaciones del mes costaron lo mismo. */
  unitPrice: number | null;
  overdue: number;
  upcoming: number;
};

export type RenewalsDashboard = {
  month: string;
  currentMonth: string;
  firstMonth: string;
  collected: number;
  count: number;
  overdue: number;
  upcoming: number;
  /** Variación % frente al mes anterior; null si no hay con qué comparar. */
  change: number | null;
  services: ServiceSummary[];
  renewals: RenewalItem[];
  stats: { debe: number; pronto: number; ok: number };
  urgent: { id: string; name: string; service: string; amount: number; dueDate: string }[];
  guide: { steps: { id: string; label: string; href: string; done: boolean }[] } | null;
};

export function isMonth(value: string | null | undefined): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function monthStart(month: string) {
  return new Date(`${month}-01T00:00:00.000Z`);
}

export function shiftMonth(month: string, by: number) {
  const d = monthStart(month);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
}

export function monthKey(date: Date) {
  return date.toISOString().slice(0, 7);
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
