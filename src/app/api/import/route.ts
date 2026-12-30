import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { commitImport, previewImport, type ImportSetup } from "@/lib/import-run";

async function formFrom(request: Request) {
  const form = await request.formData();
  const file = form.get("file");
  const rawSetup = form.get("setup");
  let setup: ImportSetup = {};
  if (typeof rawSetup === "string" && rawSetup.trim()) {
    try {
      setup = JSON.parse(rawSetup) as ImportSetup;
    } catch {
      setup = {};
    }
  }
  return {
    file: file instanceof File ? file : null,
    setup,
  };
}

export async function POST(request: Request) {
  try {
    const auth = await requireBusiness();
    if ("error" in auth) {
      return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
    }

    const { file, setup } = await formFrom(request);
    if (!file) {
      return NextResponse.json({ ok: false, error: "Sube un archivo." }, { status: 400 });
    }

    const url = new URL(request.url);
    const commit = url.searchParams.get("commit") === "1";

    if (!commit) {
      const preview = await previewImport(auth.business.id, auth.business.plan, file);
      if (!preview.ok) {
        return NextResponse.json({ ok: false, error: preview.error }, { status: 400 });
      }
      const rows = preview.rows;
      return NextResponse.json({
        ok: true,
        rows,
        ready: rows.filter((row) => row.ok).length,
        pending: rows.filter((row) => row.pendingAccount).length,
        errors: rows.filter((row) => !row.ok && !row.pendingAccount).length,
        missingAccounts: preview.missingAccounts,
        missingServices: preview.missingServices,
      });
    }

    const result = await commitImport(auth.business.id, auth.business.plan, file, setup);
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: "No se pudo leer la lista." },
      { status: 500 },
    );
  }
}
