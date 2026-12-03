import type { PaymentStatus } from "@prisma/client";

/** Venezuela (America/Caracas) es UTC-4 todo el año, sin horario de verano. */
const VET_OFFSET_MS = -4 * 60 * 60 * 1000;

/** Fecha de "hoy" en Venezuela, como medianoche UTC (YYYY-MM-DD). */
export function todayInVenezuela(now = new Date()) {
  const vet = new Date(now.getTime() + VET_OFFSET_MS);
  return new Date(Date.UTC(vet.getUTCFullYear(), vet.getUTCMonth(), vet.getUTCDate()));
}

/** Hora actual (0-23) en Venezuela. */
export function hourInVenezuela(now = new Date()) {
  return new Date(now.getTime() + VET_OFFSET_MS).getUTCHours();
}

/** Días hasta el vencimiento: 0 = hoy, negativo = ya venció. */
export function daysUntilDue(dueDate: Date, now = new Date()) {
  const due = new Date(
    Date.UTC(dueDate.getUTCFullYear(), dueDate.getUTCMonth(), dueDate.getUTCDate()),
  );
  return Math.round((due.getTime() - todayInVenezuela(now).getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Calcula estado según fecha de vencimiento (hoy en hora de Venezuela).
 * - Plan Simple (deudores): rojo recién al día siguiente del vencimiento.
 * - Servicios digitales (`redOnDueDay`): rojo desde el mismo día que vence.
 */
export function computePaymentStatus(
  dueDate: Date,
  now = new Date(),
  options?: { redOnDueDay?: boolean },
): PaymentStatus {
  const diffDays = daysUntilDue(dueDate, now);

  if (options?.redOnDueDay ? diffDays <= 0 : diffDays < 0) return "debe";
  if (diffDays <= 3) return "pronto";
  return "ok";
}

/** Estado de una persona dentro de un servicio digital. */
export function computeMemberStatus(dueDate: Date, now = new Date()): PaymentStatus {
  return computePaymentStatus(dueDate, now, { redOnDueDay: true });
}
