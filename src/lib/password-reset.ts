import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";

export const RESET_TTL_MS = 60 * 60 * 1000;

export function hashResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function createResetToken() {
  return randomBytes(32).toString("base64url");
}

/** Invalida enlaces anteriores y crea uno nuevo. Devuelve el token en claro (solo para el correo). */
export async function issuePasswordReset(businessId: string) {
  const token = createResetToken();
  const now = new Date();

  await prisma.$transaction([
    prisma.passwordReset.updateMany({
      where: { businessId, usedAt: null },
      data: { usedAt: now },
    }),
    prisma.passwordReset.create({
      data: {
        businessId,
        tokenHash: hashResetToken(token),
        expiresAt: new Date(now.getTime() + RESET_TTL_MS),
      },
    }),
  ]);

  return token;
}

export async function findValidReset(token: string) {
  if (!token || token.length < 20 || token.length > 200) return null;

  const row = await prisma.passwordReset.findUnique({
    where: { tokenHash: hashResetToken(token) },
    include: { business: { select: { id: true, email: true, name: true } } },
  });

  if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) return null;
  return row;
}
