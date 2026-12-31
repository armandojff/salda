import type { Debtor } from "@/lib/demo-data";
import { DEFAULT_TEMPLATES, fillTemplate, type MessageTemplates } from "@/lib/message-templates";
import { buildExpiringMessage } from "@/lib/notify-credentials";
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

/** Aviso del plan Simple según el estado del cliente. */
export function buildDebtorMessage(debtor: Debtor, templates: MessageTemplates) {
  return debtor.status === "pronto"
    ? buildExpiringMessage(debtor.name, debtor.service, debtor.dueDate, debtor.amount, templates.soon)
    : buildPaymentReminderMessage(debtor, templates.pay);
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
