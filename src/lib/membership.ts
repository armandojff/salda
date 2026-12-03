import type { Business, MembershipStatus } from "@prisma/client";

export type MembershipGate =
  | { ok: true }
  | { ok: false; code: "pending" | "blocked" | "expired"; error: string };

export function evaluateMembership(
  business: Pick<Business, "status" | "membershipExpiresAt">,
): MembershipGate {
  const status = business.status as MembershipStatus;

  if (status === "pending") {
    return {
      ok: false,
      code: "pending",
      error:
        "Tu cuenta está pendiente de activación. Contáctanos por WhatsApp tras el pago para habilitar el acceso.",
    };
  }

  if (status === "blocked") {
    return {
      ok: false,
      code: "blocked",
      error: "Tu cuenta está bloqueada. Escríbenos por WhatsApp para más información.",
    };
  }

  if (
    business.membershipExpiresAt &&
    business.membershipExpiresAt.getTime() <= Date.now()
  ) {
    return {
      ok: false,
      code: "expired",
      error:
        "Tu membresía venció. Renueva por WhatsApp para volver a entrar al panel.",
    };
  }

  return { ok: true };
}

export function addMembershipDays(from: Date, days: number) {
  const d = new Date(from);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}
