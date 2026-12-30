import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { templateCsv, templateFilename } from "@/lib/import-clients";
import { planOf } from "@/lib/import-file";

export async function GET() {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const plan = planOf(auth.business.plan);
  return new NextResponse(templateCsv(plan), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${templateFilename(plan)}"`,
    },
  });
}
