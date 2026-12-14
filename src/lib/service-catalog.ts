import { prisma } from "@/lib/db";

/** Clave de comparación: "netflix" y "Netflix " son el mismo servicio. */
export function nameKey(name: string) {
  return name.trim().toLowerCase();
}

/** Monto en USD (> 0). Acepta coma o punto. Devuelve null si está vacío o no es válido. */
export function parsePrice(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).trim().replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0 || n > 100_000) return null;
  return n;
}

/** Cupos por cuenta: entero 1–50. */
export function parseMaxSeats(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  const n = Number(String(raw).trim());
  if (!Number.isInteger(n) || n < 1 || n > 50) return null;
  return n;
}

export function findCatalogEntry(businessId: string, name: string) {
  return prisma.serviceCatalog.findUnique({
    where: { businessId_nameKey: { businessId, nameKey: nameKey(name) } },
  });
}

/** Lista de servicios del comercio (nombre, monto y cupos), sin depender de que tenga cuentas. */
export async function listCatalog(businessId: string) {
  const rows = await prisma.serviceCatalog.findMany({
    where: { businessId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, price: true, maxSeats: true },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    price: Number(r.price),
    maxSeats: r.maxSeats,
  }));
}

/**
 * Crea el servicio en la lista si no existe y devuelve su entrada.
 * Si ya existe, la devuelve tal cual (el nombre oficial es el guardado).
 */
export async function ensureCatalogEntry(
  businessId: string,
  name: string,
  price: number,
  maxSeats = 5,
) {
  const existing = await findCatalogEntry(businessId, name);
  if (existing) return existing;
  try {
    return await prisma.serviceCatalog.create({
      data: {
        businessId,
        name: name.trim(),
        nameKey: nameKey(name),
        price,
        maxSeats,
      },
    });
  } catch {
    // Carrera: otra petición lo creó justo ahora.
    const again = await findCatalogEntry(businessId, name);
    if (again) return again;
    throw new Error("No se pudo guardar el servicio en la lista.");
  }
}

/** Aplica un monto a todas las cuentas de ese servicio y a la lista. */
export async function setServicePrice(businessId: string, name: string, price: number) {
  await prisma.sharedAccount.updateMany({
    where: { businessId, service: { equals: name, mode: "insensitive" } },
    data: { price },
  });
  await prisma.serviceCatalog.updateMany({
    where: { businessId, nameKey: nameKey(name) },
    data: { price },
  });
}
