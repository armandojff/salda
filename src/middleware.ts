import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify, SignJWT } from "jose";

const SESSION_COOKIE = "salda_session";
const ADMIN_SESSION_COOKIE = "salda_admin_session";
const SESSION_DAYS = 30;
const SESSION_MAX_AGE = 60 * 60 * 24 * SESSION_DAYS;
const SESSION_REFRESH_AFTER = 60 * 60 * 24;

function getSecret() {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      return null;
    }
    return new TextEncoder().encode("salda-dev-secret-change-me");
  }
  return new TextEncoder().encode(secret);
}

async function readToken(token: string | undefined, expectedTyp: string) {
  if (!token) return null;
  const secret = getSecret();
  if (!secret) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    if (payload.typ && payload.typ !== expectedTyp) return null;
    return payload;
  } catch {
    return null;
  }
}

async function hasValidToken(token: string | undefined, expectedTyp: string) {
  return Boolean(await readToken(token, expectedTyp));
}

async function renewSession(payload: Awaited<ReturnType<typeof readToken>>) {
  const secret = getSecret();
  if (!payload || !secret) return null;
  const issuedAt = typeof payload.iat === "number" ? payload.iat : 0;
  if (Date.now() / 1000 - issuedAt < SESSION_REFRESH_AFTER) return null;
  const businessId = payload.businessId;
  const email = payload.email;
  const plan = payload.plan;
  if (typeof businessId !== "string" || typeof email !== "string" || typeof plan !== "string") {
    return null;
  }
  return new SignJWT({ businessId, email, plan, typ: "business" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret);
}

function withSecurityHeaders(res: NextResponse) {
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  return res;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/admin")) {
    if (pathname === "/admin/login") {
      const ok = await hasValidToken(
        request.cookies.get(ADMIN_SESSION_COOKIE)?.value,
        "platform_admin",
      );
      if (ok) {
        return withSecurityHeaders(
          NextResponse.redirect(new URL("/admin", request.url)),
        );
      }
      return withSecurityHeaders(NextResponse.next());
    }

    const ok = await hasValidToken(
      request.cookies.get(ADMIN_SESSION_COOKIE)?.value,
      "platform_admin",
    );
    if (!ok) {
      return withSecurityHeaders(
        NextResponse.redirect(new URL("/admin/login", request.url)),
      );
    }
    return withSecurityHeaders(NextResponse.next());
  }

  if (pathname.startsWith("/app")) {
    const payload = await readToken(
      request.cookies.get(SESSION_COOKIE)?.value,
      "business",
    );
    if (!payload) {
      return withSecurityHeaders(
        NextResponse.redirect(new URL("/login", request.url)),
      );
    }
    const renewed = await renewSession(payload);
    const res = withSecurityHeaders(NextResponse.next());
    if (renewed) {
      res.cookies.set(SESSION_COOKIE, renewed, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: SESSION_MAX_AGE,
      });
    }
    return res;
  }

  return withSecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/app", "/app/:path*", "/admin", "/admin/:path*"],
};
