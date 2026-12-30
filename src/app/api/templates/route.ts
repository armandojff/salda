import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  cleanTemplate,
  readTemplates,
  templatesForPlan,
  type MessageTemplates,
  type TemplateKey,
} from "@/lib/message-templates";

export async function GET() {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  const streaming = auth.business.plan === "streaming";
  return NextResponse.json({
    ok: true,
    keys: templatesForPlan(streaming),
    templates: readTemplates(auth.business.messageTemplates),
  });
}

export async function PATCH(request: Request) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => ({}))) as Partial<Record<TemplateKey, unknown>>;
  const allowed = new Set(templatesForPlan(auth.business.plan === "streaming"));
  const current = readTemplates(auth.business.messageTemplates);
  const next: MessageTemplates = { ...current };

  for (const key of allowed) {
    if (!(key in body)) continue;
    const text = cleanTemplate(body[key]);
    if (!text) {
      return NextResponse.json(
        { ok: false, error: "Cada mensaje debe tener texto y no pasar de 700 caracteres." },
        { status: 400 },
      );
    }
    next[key] = text;
  }

  await prisma.business.update({
    where: { id: auth.business.id },
    data: { messageTemplates: next },
  });
  return NextResponse.json({ ok: true, templates: next });
}
