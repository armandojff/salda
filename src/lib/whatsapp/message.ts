import type { Debtor } from "@/lib/demo-data";
import { DEFAULT_TEMPLATES, fillTemplate } from "@/lib/message-templates";
import { normalizePhone } from "@/lib/phone";

export { normalizePhone };

export function buildPaymentReminderMessage(
  debtor: Debtor,
  template = DEFAULT_TEMPLATES.pay,
) {
  return fillTemplate(template, {
    nombre: debtor.name,
    servicio: debtor.service,
    monto: `$${debtor.amount}`,
    fecha: debtor.dueDate,
  });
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
