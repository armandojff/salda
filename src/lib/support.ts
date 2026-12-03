/** WhatsApp de soporte/activación (público, solo número de contacto). */
export function getSupportWhatsApp() {
  const raw = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "584000000000";
  return raw.replace(/\D/g, "");
}

export function getSupportWaMeUrl(message?: string) {
  const phone = getSupportWhatsApp();
  const text =
    message ||
    "Hola Salda, ya me registré y realicé el pago. Quiero activar mi cuenta.";
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
