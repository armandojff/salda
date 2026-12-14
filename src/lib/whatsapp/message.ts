import type { Debtor } from "@/lib/demo-data";
import { normalizePhone } from "@/lib/phone";

export { normalizePhone };

export function buildPaymentReminderMessage(debtor: Debtor) {
  return `Hola ${debtor.name}, te recordamos tu pago de $${debtor.amount} por ${debtor.service}, con vencimiento el ${debtor.dueDate}. ¿Me confirmas cuando puedas?`;
}

/** chatId de Green API / WhatsApp: 58412...@c.us */
export function toWhatsAppChatId(phone: string) {
  return `${normalizePhone(phone)}@c.us`;
}

export function buildWaMeUrl(phone: string, message?: string) {
  const base = `https://wa.me/${normalizePhone(phone)}`;
  const text = message?.trim();
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
