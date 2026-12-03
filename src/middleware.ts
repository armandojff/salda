import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE = "salda_session";
const ADMIN_SESSION_COOKIE = "salda_admin_session";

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

async function hasValidToken(
  token: string | undefined,
  expectedTyp: string,
): Promise<boolean> {
  if (!token) return false;
  const secret = getSecret();
  if (!secret) return false;
  try {
    const { payload } = await jwtVerify(token, secret);
    if (payload.typ && payload.typ !== expectedTyp) return false;
    return true;
  } catch {
    return false;
  }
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
    const ok = await hasValidToken(
      request.cookies.get(SESSION_COOKIE)?.value,
      "business",
    );
    if (!ok) {
      return withSecurityHeaders(
        NextResponse.redirect(new URL("/login", request.url)),
      );
    }
  }

  return withSecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/app/:path*", "/admin", "/admin/:path*"],
};
