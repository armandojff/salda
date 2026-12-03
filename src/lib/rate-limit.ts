import { prisma } from "@/lib/db";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

export async function assertRateLimit(kind: string, key: string) {
  const since = new Date(Date.now() - WINDOW_MS);
  const count = await prisma.authAttempt.count({
    where: { kind, key, createdAt: { gte: since } },
  });

  if (count >= MAX_ATTEMPTS) {
    return {
      ok: false as const,
      error: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
      status: 429 as const,
    };
  }

  return { ok: true as const };
}

export async function recordFailedAttempt(kind: string, key: string) {
  const since = new Date(Date.now() - WINDOW_MS);
  await prisma.authAttempt.create({ data: { kind, key } });
  void prisma.authAttempt
    .deleteMany({ where: { createdAt: { lt: since } } })
    .catch(() => undefined);
}

export function clientKey(request: Request, identity: string) {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || "unknown";
  return `${ip}:${identity.toLowerCase()}`;
}
