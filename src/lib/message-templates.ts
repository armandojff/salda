export const TEMPLATE_KEYS = [
  "pay",
  "soon",
  "before",
  "due",
  "after",
  "credentials",
] as const;

export type TemplateKey = (typeof TEMPLATE_KEYS)[number];
export type MessageTemplates = Record<TemplateKey, string>;

export const TEMPLATE_MAX = 700;

export const DEFAULT_TEMPLATES: MessageTemplates = {
  pay: "Hola {nombre}, te recordamos tu pago de {monto} por {servicio}, con vencimiento el {fecha}. ¿Me confirmas cuando puedas?",
  soon: "Hola {nombre}, tu servicio de {servicio} está por vencerse ({fecha}).{monto_linea} Renueva a tiempo para no perder el acceso.",
  before:
    "Hola {nombre}, mañana ({fecha}) vence tu servicio de {servicio}.{monto_linea} Recuerda realizar tu pago para no perder el acceso.",
  due: "Hola {nombre}, hoy vence tu servicio de {servicio}.{monto_linea} Recuerda realizar tu pago.",
  after:
    "Hola {nombre}, tu servicio de {servicio} venció ayer ({fecha}).{monto_linea} Realiza tu pago para volver a tener acceso.",
  credentials: `Hola {nombre}, estos son tus datos actualizados de {servicio}:

Servicio: {servicio}
Correo: {correo}
Clave: {clave}

Guárdalos. Si tienes dudas, escríbenos.`,
};

export const TEMPLATE_FIELDS: Record<
  TemplateKey,
  { label: string; hint: string; vars: string[] }
> = {
  pay: {
    label: "Aviso de cobro",
    hint: "Se usa cuando un cliente debe o ya venció.",
    vars: ["nombre", "servicio", "monto", "fecha"],
  },
  soon: {
    label: "Aviso de vencimiento próximo",
    hint: "Se usa cuando el pago está por vencer.",
    vars: ["nombre", "servicio", "fecha", "monto_linea"],
  },
  before: {
    label: "Vence mañana",
    hint: "Aviso del día anterior al vencimiento.",
    vars: ["nombre", "servicio", "fecha", "monto_linea"],
  },
  due: {
    label: "Vence hoy",
    hint: "Aviso del mismo día del vencimiento.",
    vars: ["nombre", "servicio", "monto_linea"],
  },
  after: {
    label: "Venció ayer",
    hint: "Aviso del día siguiente al vencimiento.",
    vars: ["nombre", "servicio", "fecha", "monto_linea"],
  },
  credentials: {
    label: "Envío de clave",
    hint: "Se envía solo a quienes siguen al día o por vencer.",
    vars: ["nombre", "servicio", "correo", "clave"],
  },
};

export function templatesForPlan(streaming: boolean): TemplateKey[] {
  return streaming ? ["before", "due", "after", "credentials"] : ["pay", "soon"];
}

export function readTemplates(raw: unknown): MessageTemplates {
  const saved = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const next = { ...DEFAULT_TEMPLATES };
  for (const key of TEMPLATE_KEYS) {
    const value = saved[key];
    if (typeof value === "string" && value.trim()) next[key] = value.trim();
  }
  return next;
}

export function fillTemplate(template: string, vars: Record<string, string>) {
  return template.replace(/\{([a-z_]+)\}/g, (_, key: string) => vars[key] ?? "");
}

export function cleanTemplate(value: unknown) {
  if (typeof value !== "string") return null;
  const text = value.replace(/\r\n/g, "\n").trim();
  if (!text || text.length > TEMPLATE_MAX) return null;
  return text;
}
