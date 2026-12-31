/** Destino de un enlace directo a Servicios (desde el Dashboard o Importar). */
export type ServicesIntent = { tab: "catalog" } | { person: string };

let pending: ServicesIntent | null = null;

/** Se guarda aquí hasta que la página de Servicios lo aplica. */
export function rememberServicesIntent(intent: ServicesIntent) {
  pending = intent;
}

export function peekServicesIntent() {
  return pending;
}

export function clearServicesIntent() {
  pending = null;
}
