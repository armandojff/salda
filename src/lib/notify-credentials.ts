import { DEFAULT_TEMPLATES, fillTemplate } from "@/lib/message-templates";

export function buildCredentialsMessage(
  memberName: string,
  service: string,
  email: string,
  password: string,
  template = DEFAULT_TEMPLATES.credentials,
) {
  return fillTemplate(template, {
    nombre: memberName,
    servicio: service,
    correo: email,
    clave: password,
  });
}

export function buildExpiringMessage(
  memberName: string,
  service: string,
  dueDate: string,
  amount?: number,
  template = DEFAULT_TEMPLATES.soon,
) {
  const monto = amount && amount > 0 ? `$${amount}` : "";
  return fillTemplate(template, {
    nombre: memberName,
    servicio: service,
    fecha: dueDate,
    monto,
    monto_linea: monto ? ` Monto: ${monto}.` : "",
  });
}
