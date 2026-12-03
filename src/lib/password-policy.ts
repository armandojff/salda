/** Política de contraseña para dueños de negocio (MVP robusto, no banco). */
export function validatePassword(password: string): { ok: true } | { ok: false; error: string } {
  if (!password || password.length < 8) {
    return { ok: false, error: "La contraseña debe tener al menos 8 caracteres." };
  }
  if (password.length > 128) {
    return { ok: false, error: "La contraseña es demasiado larga." };
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      ok: false,
      error: "La contraseña debe incluir al menos una letra y un número.",
    };
  }
  return { ok: true };
}
