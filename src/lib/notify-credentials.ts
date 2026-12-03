export function buildCredentialsMessage(
  memberName: string,
  service: string,
  email: string,
  password: string,
) {
  return `Hola ${memberName}, estos son tus datos actualizados de ${service}:

Servicio: ${service}
Correo: ${email}
Clave: ${password}

Guárdalos. Si tienes dudas, escríbenos.`;
}

export function buildExpiringMessage(
  memberName: string,
  service: string,
  dueDate: string,
  amount?: number,
) {
  const amountPart =
    amount && amount > 0 ? ` Monto: $${amount}.` : "";
  return `Hola ${memberName}, tu servicio de ${service} está por vencerse (${dueDate}).${amountPart} Renueva a tiempo para no perder el acceso.`;
}
