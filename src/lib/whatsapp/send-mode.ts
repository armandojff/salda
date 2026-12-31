/** Forma en que cada comercio envía sus avisos por WhatsApp. */
export type WaSendMode = "automatic" | "manual";

export const WA_SEND_MODES: { id: WaSendMode; label: string; short: string; hint: string }[] = [
  {
    id: "automatic",
    label: "Envío automático",
    short: "Automático",
    hint: "Tocas Enviar y Salda manda el mensaje por ti, sin salir de la app.",
  },
  {
    id: "manual",
    label: "Envío manual",
    short: "Manual",
    hint: "Se abre tu WhatsApp con el mensaje ya escrito y tú tocas Enviar.",
  },
];

export function isWaSendMode(value: unknown): value is WaSendMode {
  return value === "automatic" || value === "manual";
}

export function readWaSendMode(value: unknown): WaSendMode {
  return isWaSendMode(value) ? value : "automatic";
}

export const WA_SEND_MODE_CHANGED =
  "Cambiaste la forma de envío en otra pantalla. Inténtalo de nuevo.";
