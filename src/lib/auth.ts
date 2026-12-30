import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { Plan } from "@prisma/client";
import { prisma } from "@/lib/db";
import { evaluateMembership } from "@/lib/membership";

export const SESSION_COOKIE = "salda_session";
/** Días que dura la sesión si el comercio sigue usando Salda. */
export const SESSION_DAYS = 30;
export const SESSION_MAX_AGE = 60 * 60 * 24 * SESSION_DAYS;
const BCRYPT_ROUNDS = 12;

function getSecret() {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET es obligatorio en producción.");
    }
    return new TextEncoder().encode("salda-dev-secret-change-me");
  }
  return new TextEncoder().encode(secret);
}

export type SessionPayload = {
  businessId: string;
  email: string;
  plan: Plan;
  /** Momento de emisión del token, en segundos. */
  issuedAt: number;
};

export type SessionInput = Omit<SessionPayload, "issuedAt">;

export async function hashPassword(password: string) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createSession(payload: SessionInput) {
  const token = await new SignJWT({
    businessId: payload.businessId,
    email: payload.email,
    plan: payload.plan,
    typ: "business",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(getSecret());

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (payload.typ && payload.typ !== "business") return null;
    const businessId = payload.businessId as string | undefined;
    const email = payload.email as string | undefined;
    const plan = payload.plan as Plan | undefined;
    const issuedAt = typeof payload.iat === "number" ? payload.iat : 0;
    if (!businessId || !email || !plan) return null;
    return { businessId, email, plan, issuedAt };
  } catch {
    return null;
  }
}

export async function requireBusiness() {
  const session = await getSession();
  if (!session) {
    return { error: "No autenticado." as const, status: 401 as const };
  }

  const business = await prisma.business.findUnique({
    where: { id: session.businessId },
  });

  if (!business) {
    await destroySession();
    return { error: "Negocio no encontrado." as const, status: 401 as const };
  }

  if (
    business.passwordChangedAt &&
    session.issuedAt < Math.floor(business.passwordChangedAt.getTime() / 1000)
  ) {
    await destroySession();
    return { error: "No autenticado." as const, status: 401 as const };
  }

  const gate = evaluateMembership(business);
  if (!gate.ok) {
    return {
      error: gate.error,
      status: 403 as const,
      code: gate.code,
    };
  }

  return { business, session };
}
