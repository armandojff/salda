/**
 * Teléfonos para WhatsApp (E.164 sin +).
 * Se guardan solo dígitos. Acepta formatos locales 04… / 4… (se normalizan a 58…)
 * y números de otros países con código (ej. 57…, 52…, 1…).
 */

/** E.164: máximo 15 dígitos; mínimo práctico para WhatsApp. */
export const PHONE_MAX_DIGITS = 15;
export const PHONE_MIN_DIGITS = 10;

const PHONE_HINT =
  "Código de país + número. Ej. 04241587905, 584241587905 o 573001234567.";

/** Solo dígitos; máximo 15 (E.164). Bloquea letras y símbolos. */
export function sanitizePhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  // 00… internacional → quita los ceros de salida
  if (digits.startsWith("00")) digits = digits.slice(2);
  return digits.slice(0, PHONE_MAX_DIGITS);
}

/** Bloquea letras/símbolos en teclado (deja pasar controles y atajos). */
export function phoneKeyDownGuard(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  preventDefault: () => void;
}) {
  if (
    e.key.length === 1 &&
    !/[0-9]/.test(e.key) &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey
  ) {
    e.preventDefault();
  }
}

/**
 * Normaliza a dígitos internacionales.
 * - 04241587905 → 584241587905
 * - 4241587905 → 584241587905
 * - 584241587905 / 573001234567 → igual
 */
export function normalizePhone(input: string): string {
  const digits = sanitizePhoneInput(input);

  // Local con 0: 04XXXXXXXXX (11 dígitos) → 58 + sin el 0
  if (/^04\d{9}$/.test(digits)) {
    return `58${digits.slice(1)}`;
  }
  // Local sin 0 ni código: 4XXXXXXXXX (10 dígitos, móvil) → 58…
  if (/^4\d{9}$/.test(digits)) {
    return `58${digits}`;
  }

  return digits;
}

/**
 * Valida y normaliza un celular completo para WhatsApp.
 * Acepta locales 04…/4… y cualquier país en formato internacional (10–15 dígitos).
 */
export function validatePhone(
  input: string | null | undefined,
): { ok: true; phone: string } | { ok: false; error: string } {
  const raw = (input ?? "").trim();
  if (!raw) {
    return { ok: false, error: "El teléfono es obligatorio." };
  }

  const phone = normalizePhone(raw);

  if (phone.startsWith("0")) {
    return {
      ok: false,
      error: "Si usas 0 al inicio, debe ser un local de 11 dígitos (ej. 04241587905). Si no, quita el 0 e incluye el código de país.",
    };
  }

  if (!/^[1-9]\d{9,14}$/.test(phone)) {
    return { ok: false, error: PHONE_HINT };
  }

  return { ok: true, phone };
}

/** Feedback en vivo mientras el usuario escribe (solo dígitos ya sanitizados). */
export function phoneLiveFeedback(digits: string): {
  ok: boolean;
  complete: boolean;
  message: string;
} {
  if (!digits) {
    return { ok: false, complete: false, message: PHONE_HINT };
  }

  const check = validatePhone(digits);
  if (check.ok) {
    return { ok: true, complete: true, message: "Número listo." };
  }

  // Local con 0: espera exactamente 11
  if (digits.startsWith("0")) {
    if (digits.length < 11) {
      return {
        ok: false,
        complete: false,
        message: `Faltan dígitos (${digits.length}/11).`,
      };
    }
    return {
      ok: false,
      complete: true,
      message: "Formato local inválido. Prueba 04241587905 o el número con código de país.",
    };
  }

  // Local corto 4… (10) o internacional en curso
  if (digits.length < PHONE_MIN_DIGITS) {
    return {
      ok: false,
      complete: false,
      message: `Faltan dígitos (${digits.length}/${PHONE_MIN_DIGITS}–${PHONE_MAX_DIGITS}). Incluye código de país.`,
    };
  }

  return {
    ok: false,
    complete: true,
    message: PHONE_HINT,
  };
}
