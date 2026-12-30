import type { ReminderKind } from "@prisma/client";
import { prisma } from "@/lib/db";
import { formatPrice } from "@/lib/money";
import { DEFAULT_TEMPLATES, fillTemplate, readTemplates } from "@/lib/message-templates";
import { getBusinessRate } from "@/lib/rates";
import { computeMemberStatus, daysUntilDue, hourInVenezuela, todayInVenezuela } from "@/lib/payment-status";

/** Hora (Venezuela) desde la que se habilitan los avisos de pago del día. */
export const REMINDER_HOUR_VET = 12;

/**
 * Avisos de pago: 1 día antes, el mismo día y 1 día después del vencimiento.
 * Fuera de esos 3 días no hay más avisos.
 */
export function reminderKindForDays(diffDays: number): ReminderKind | null {
  if (diffDays === 1) return "before";
  if (diffDays === 0) return "due";
  if (diffDays === -1) return "after";
  return null;
}

export function reminderKindLabel(kind: ReminderKind) {
  if (kind === "before") return "Vence mañana";
  if (kind === "due") return "Vence hoy";
  return "Venció ayer";
}

export function buildPaymentReminderText(options: {
  name: string;
  service: string;
  dueDate: string;
  kind: ReminderKind;
  amount?: number;
  /** Bs por 1 USD según la tasa del comercio (para mostrar el equivalente). */
  rate?: number | null;
  template?: string;
}) {
  const monto =
    options.amount && options.amount > 0
      ? formatPrice(options.amount, options.rate ?? null)
      : "";
  const template =
    options.template ??
    (options.kind === "before"
      ? DEFAULT_TEMPLATES.before
      : options.kind === "due"
        ? DEFAULT_TEMPLATES.due
        : DEFAULT_TEMPLATES.after);
  return fillTemplate(template, {
    nombre: options.name,
    servicio: options.service,
    fecha: options.dueDate,
    monto,
    monto_linea: monto ? ` Monto: ${monto}.` : "",
  });
}

export type TodayReminder = {
  memberId: string;
  name: string;
  phone: string;
  service: string;
  dueDate: string;
  amount: number;
  /** Bs por 1 USD con la tasa del comercio (null si no hay). */
  rate: number | null;
  kind: ReminderKind;
  kindLabel: string;
  message: string;
  sent: boolean;
};

export function remindersAvailableNow(now = new Date()) {
  return hourInVenezuela(now) >= REMINDER_HOUR_VET;
}

/** Calcula los avisos de pago que tocan hoy para un comercio (sin enviar nada). */
export async function getTodayReminders(businessId: string, now = new Date()) {
  const available = remindersAvailableNow(now);
  const business = await prisma.business.findUniqueOrThrow({ where: { id: businessId } });
  const rate = (await getBusinessRate(business)).value;
  const templates = readTemplates(business.messageTemplates);
  const today = todayInVenezuela(now);
  const from = new Date(today);
  from.setUTCDate(from.getUTCDate() - 1);
  const to = new Date(today);
  to.setUTCDate(to.getUTCDate() + 1);

  const members = await prisma.member.findMany({
    where: {
      account: { businessId },
      dueDate: { gte: from, lte: to },
    },
    include: { account: true, reminders: true },
    orderBy: { dueDate: "asc" },
  });

  const reminders: TodayReminder[] = [];
  for (const m of members) {
    const kind = reminderKindForDays(daysUntilDue(m.dueDate, now));
    if (!kind) continue;
    const dueDate = m.dueDate.toISOString().slice(0, 10);
    const sent = m.reminders.some(
      (r) => r.kind === kind && r.forDate.toISOString().slice(0, 10) === dueDate,
    );
    // El monto es el precio del servicio (USD), igual para todas las personas.
    const amount = Number(m.account.price);
    reminders.push({
      memberId: m.id,
      name: m.name,
      phone: m.phone,
      service: m.account.service,
      dueDate,
      amount,
      rate,
      kind,
      kindLabel: reminderKindLabel(kind),
      message: buildPaymentReminderText({
        name: m.name,
        service: m.account.service,
        dueDate,
        kind,
        amount,
        rate,
        template: templates[kind],
      }),
      sent,
    });
  }

  return { available, reminders };
}

export { computeMemberStatus };
