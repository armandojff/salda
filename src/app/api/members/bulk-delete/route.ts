import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";

const MAX_IDS = 500;

/**
 * Elimina varias personas de una vez (pueden ser de cuentas distintas).
 * Todo o nada: si alguna no pertenece al comercio, no se borra ninguna.
 */
export async function POST(request: Request) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(body.ids)
    ? [...new Set(body.ids.filter((x): x is string => typeof x === "string" && x.length > 0))]
    : [];
  if (ids.length === 0) {
    return NextResponse.json({ ok: false, error: "No elegiste a nadie." }, { status: 400 });
  }
  if (ids.length > MAX_IDS) {
    return NextResponse.json(
      { ok: false, error: `Puedes eliminar hasta ${MAX_IDS} personas a la vez.` },
      { status: 400 },
    );
  }

  const members = await prisma.member.findMany({
    where: { id: { in: ids }, account: { businessId: auth.business.id } },
    select: {
      id: true,
      name: true,
      account: { select: { id: true, service: true, email: true } },
    },
  });
  if (members.length !== ids.length) {
    return NextResponse.json(
      { ok: false, error: "Algunas personas ya no existen. Actualiza la lista e inténtalo de nuevo." },
      { status: 409 },
    );
  }

  await prisma.member.deleteMany({
    where: { id: { in: ids }, account: { businessId: auth.business.id } },
  });

  const byAccount = new Map<
    string,
    { id: string; service: string; email: string; names: string[] }
  >();
  for (const m of members) {
    const entry = byAccount.get(m.account.id) ?? { ...m.account, names: [] };
    entry.names.push(m.name);
    byAccount.set(m.account.id, entry);
  }

  return NextResponse.json({
    ok: true,
    deleted: members.length,
    accounts: [...byAccount.values()],
  });
}
