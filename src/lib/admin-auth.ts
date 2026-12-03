import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth";

export const ADMIN_SESSION_COOKIE = "salda_admin_session";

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

export type AdminSessionPayload = {
  adminId: string;
  username: string;
};

export async function createAdminSession(payload: AdminSessionPayload) {
  const token = await new SignJWT({
    adminId: payload.adminId,
    username: payload.username,
    typ: "platform_admin",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(getSecret());

  const jar = await cookies();
  jar.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function destroyAdminSession() {
  const jar = await cookies();
  jar.delete(ADMIN_SESSION_COOKIE);
}

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const jar = await cookies();
  const token = jar.get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (payload.typ !== "platform_admin") return null;
    const adminId = payload.adminId as string | undefined;
    const username = payload.username as string | undefined;
    if (!adminId || !username) return null;
    return { adminId, username };
  } catch {
    return null;
  }
}

export async function requireAdmin() {
  const session = await getAdminSession();
  if (!session) {
    return { error: "No autenticado." as const, status: 401 as const };
  }

  const admin = await prisma.platformAdmin.findUnique({
    where: { id: session.adminId },
  });

  if (!admin) {
    await destroyAdminSession();
    return { error: "Admin no encontrado." as const, status: 401 as const };
  }

  return { admin, session };
}

export async function verifyAdminCredentials(username: string, password: string) {
  const admin = await prisma.platformAdmin.findUnique({
    where: { username: username.trim().toLowerCase() },
  });
  if (!admin) return null;
  const ok = await verifyPassword(password, admin.passwordHash);
  return ok ? admin : null;
}

export { hashPassword };
