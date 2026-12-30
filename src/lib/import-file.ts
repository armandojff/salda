import readXlsxFile from "read-excel-file/node";
import {
  IMPORT_MAX_BYTES,
  parseCsv,
  type ImportPlan,
} from "@/lib/import-clients";

function cellText(value: unknown) {
  if (value == null) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return String(value).trim();
}

export async function tableFromUpload(file: File): Promise<
  { ok: true; table: string[][] } | { ok: false; error: string }
> {
  if (file.size <= 0) return { ok: false, error: "El archivo está vacío." };
  if (file.size > IMPORT_MAX_BYTES) {
    return { ok: false, error: "El archivo pesa más de 1 MB. Divide la lista." };
  }

  const name = file.name.toLowerCase();
  const bytes = Buffer.from(await file.arrayBuffer());

  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    return { ok: true, table: parseCsv(bytes.toString("utf8")) };
  }

  if (name.endsWith(".xlsx")) {
    try {
      const sheets = await readXlsxFile(bytes);
      const data = sheets[0]?.data ?? [];
      const table = data
        .map((row) => row.map((cell) => cellText(cell)))
        .filter((row) => row.some((value) => value));
      return { ok: true, table };
    } catch {
      return { ok: false, error: "No se pudo leer el Excel. Guárdalo como .xlsx o .csv." };
    }
  }

  return {
    ok: false,
    error: "Usa un archivo .csv o .xlsx. Si tienes .xls antiguo, guárdalo como .xlsx.",
  };
}

export function planOf(plan: string): ImportPlan {
  return plan === "streaming" ? "streaming" : "simple";
}
