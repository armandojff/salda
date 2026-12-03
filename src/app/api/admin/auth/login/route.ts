import { NextResponse } from "next/server";
import { createAdminSession, verifyAdminCredentials } from "@/lib/admin-auth";
import { assertRateLimit, clientKey, recordFailedAttempt } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      username?: string;
      password?: string;
    };
    const username = body.username?.trim().toLowerCase();
    const password = body.password;

    if (!username || !password) {
      return NextResponse.json(
        { ok: false, error: "Usuario y contraseña requeridos." },
        { status: 400 },
      );
    }

    const key = clientKey(request, username);
    const limited = await assertRateLimit("admin_login", key);
    if (!limited.ok) {
      return NextResponse.json(
        { ok: false, error: limited.error },
        { status: limited.status },
      );
    }

    const admin = await verifyAdminCredentials(username, password);
    if (!admin) {
      await recordFailedAttempt("admin_login", key);
      return NextResponse.json(
        { ok: false, error: "Credenciales inválidas." },
        { status: 401 },
      );
    }

    await createAdminSession({
      adminId: admin.id,
      username: admin.username,
    });

    return NextResponse.json({
      ok: true,
      admin: { id: admin.id, username: admin.username, name: admin.name },
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: "Error al iniciar sesión de admin." },
      { status: 500 },
    );
  }
}
