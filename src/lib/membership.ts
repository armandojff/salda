import type { Business, MembershipStatus } from "@prisma/client";

export type MembershipGate =
  | { ok: true }
  | { ok: false; code: "pending" | "blocked" | "expired" | "trial_ended"; error: string };

type MembershipFields = Pick<Business, "status" | "membershipExpiresAt" | "trialEndsAt">;

/** En prueba: tuvo mes gratis y aún no se le cargaron días pagados más allá de ese fin. */
export function isOnTrial(business: Pick<Business, "membershipExpiresAt" | "trialEndsAt">) {
  if (!business.trialEndsAt) return false;
  if (!business.membershipExpiresAt) return true;
  return business.membershipExpiresAt.getTime() <= business.trialEndsAt.getTime();
}

export function evaluateMembership(business: MembershipFields): MembershipGate {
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
    if (isOnTrial(business)) {
      return {
        ok: false,
        code: "trial_ended",
        error:
          "Tu mes gratis terminó. Escríbenos por WhatsApp para activar tu plan; tus datos siguen guardados.",
      };
    }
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

/** Días que faltan (redondeado hacia arriba) hasta la fecha; 0 si ya pasó. */
export function daysUntil(date: Date | null | undefined, now = Date.now()) {
  if (!date) return 0;
  return Math.max(0, Math.ceil((date.getTime() - now) / 86_400_000));
}
