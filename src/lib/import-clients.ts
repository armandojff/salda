import { validatePhone } from "@/lib/phone";
import { nameKey, parsePrice } from "@/lib/service-catalog";

export const IMPORT_MAX_ROWS = 400;
export const IMPORT_MAX_BYTES = 1_000_000;

export type ImportPlan = "simple" | "streaming";

export type ImportPreviewRow = {
  line: number;
  ok: boolean;
  error?: string;
  name: string;
  phone: string;
  service: string;
  amount?: number;
  dueDate: string;
  accountEmail?: string;
  accountId?: string;
  /** La fila es válida, pero esa cuenta todavía no existe y hay que pedir la clave. */
  pendingAccount?: boolean;
};

export type CatalogLookup = {
  name: string;
  price: number;
  maxSeats: number;
};

export type MissingAccount = {
  service: string;
  email: string;
  serviceReady: boolean;
};

export type MissingService = {
  name: string;
};

const SIMPLE_HEADERS = ["nombre", "telefono", "servicio", "monto", "vencimiento"] as const;
const STREAMING_HEADERS = [
  "servicio",
  "correo_cuenta",
  "nombre",
  "telefono",
  "vencimiento",
] as const;

const ALIASES: Record<string, string> = {
  nombre: "nombre",
  name: "nombre",
  telefono: "telefono",
  phone: "telefono",
  whatsapp: "telefono",
  celular: "telefono",
  servicio: "servicio",
  service: "servicio",
  monto: "monto",
  amount: "monto",
  precio: "monto",
  vencimiento: "vencimiento",
  fecha: "vencimiento",
  vence: "vencimiento",
  due: "vencimiento",
  correo_cuenta: "correo_cuenta",
  correo: "correo_cuenta",
  email: "correo_cuenta",
  cuenta: "correo_cuenta",
};

export function templateCsv(plan: ImportPlan) {
  const headers = plan === "streaming" ? STREAMING_HEADERS : SIMPLE_HEADERS;
  return `\uFEFF${headers.join(",")}\n`;
}

export function templateFilename(plan: ImportPlan) {
  return plan === "streaming" ? "salda-plantilla-servicios.csv" : "salda-plantilla-clientes.csv";
}

function stripMarks(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, "_");
}

function detectDelimiter(headerLine: string) {
  const commas = headerLine.split(",").length;
  const semis = headerLine.split(";").length;
  return semis > commas ? ";" : ",";
}

/** CSV simple con comillas. Excel en español suele usar punto y coma. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const firstLine = src.split("\n").find((line) => line.trim()) ?? "";
  const delim = detectDelimiter(firstLine);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
      continue;
    }
    if (ch === delim) {
      row.push(cell);
      cell = "";
      continue;
    }
    if (ch === "\n") {
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += ch;
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

export function parseDueDate(raw: string): string | null {
  const value = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const latam = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value);
  let year = 0;
  let month = 0;
  let day = 0;
  if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else if (latam) {
    day = Number(latam[1]);
    month = Number(latam[2]);
    year = Number(latam[3]);
  } else {
    return null;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function headerIndex(headers: string[], plan: ImportPlan) {
  const mapped = headers.map((header) => ALIASES[stripMarks(header)] ?? "");
  const needed = plan === "streaming" ? STREAMING_HEADERS : SIMPLE_HEADERS;
  const index: Record<string, number> = {};
  for (const key of needed) {
    const at = mapped.indexOf(key);
    if (at < 0) return null;
    index[key] = at;
  }
  return index;
}

function cell(row: string[], index: Record<string, number>, key: string) {
  return (row[index[key]] ?? "").trim();
}

export type AccountLookup = {
  id: string;
  service: string;
  email: string;
  price: number;
  seats: number;
  maxSeats: number;
  phones: Set<string>;
};

export function previewRows(
  plan: ImportPlan,
  table: string[][],
  accounts: AccountLookup[],
  existingSimple: Set<string>,
  catalog: CatalogLookup[] = [],
):
  | {
      ok: true;
      rows: ImportPreviewRow[];
      missingAccounts: MissingAccount[];
      missingServices: MissingService[];
    }
  | { ok: false; error: string } {
  if (table.length < 2) {
    return { ok: false, error: "El archivo no tiene filas de clientes. Usa la plantilla." };
  }
  const index = headerIndex(table[0], plan);
  if (!index) {
    const headers = plan === "streaming" ? STREAMING_HEADERS.join(", ") : SIMPLE_HEADERS.join(", ");
    return {
      ok: false,
      error: `La primera fila debe tener estas columnas: ${headers}.`,
    };
  }

  const body = table.slice(1);
  if (body.length > IMPORT_MAX_ROWS) {
    return { ok: false, error: `Puedes subir hasta ${IMPORT_MAX_ROWS} clientes por archivo.` };
  }

  const accountByKey = new Map(
    accounts.map((account) => [`${nameKey(account.service)}|${account.email.trim().toLowerCase()}`, account]),
  );
  const catalogByKey = new Map(catalog.map((item) => [nameKey(item.name), item]));
  const pendingSeats = new Map<string, number>();
  const seen = new Set<string>();
  const rows: ImportPreviewRow[] = [];
  const missingAccounts = new Map<string, MissingAccount>();
  const missingServices = new Map<string, MissingService>();

  body.forEach((raw, i) => {
    const line = i + 2;
    const name = cell(raw, index, "nombre");
    const phoneRaw = cell(raw, index, "telefono");
    const service = cell(raw, index, "servicio");
    const dueRaw = cell(raw, index, "vencimiento");
    const base = { line, name, phone: phoneRaw, service, dueDate: dueRaw };

    if (!name) {
      rows.push({ ...base, ok: false, error: "Falta el nombre." });
      return;
    }
    const phoneCheck = validatePhone(phoneRaw);
    if (!phoneCheck.ok) {
      rows.push({ ...base, ok: false, error: phoneCheck.error });
      return;
    }
    const dueDate = parseDueDate(dueRaw);
    if (!dueDate) {
      rows.push({
        ...base,
        phone: phoneCheck.phone,
        ok: false,
        error: "La fecha debe ser AAAA-MM-DD o DD/MM/AAAA.",
      });
      return;
    }

    if (plan === "simple") {
      const amount = parsePrice(cell(raw, index, "monto"));
      if (!service) {
        rows.push({ ...base, phone: phoneCheck.phone, dueDate, ok: false, error: "Falta el servicio." });
        return;
      }
      if (amount == null) {
        rows.push({
          ...base,
          phone: phoneCheck.phone,
          dueDate,
          ok: false,
          error: "El monto debe ser un número mayor que 0.",
        });
        return;
      }
      const dup = `${phoneCheck.phone}|${nameKey(service)}`;
      if (existingSimple.has(dup) || seen.has(dup)) {
        rows.push({
          ...base,
          phone: phoneCheck.phone,
          dueDate,
          amount,
          ok: false,
          error: "Ese teléfono ya está en ese servicio.",
        });
        return;
      }
      seen.add(dup);
      rows.push({
        line,
        ok: true,
        name,
        phone: phoneCheck.phone,
        service,
        amount,
        dueDate,
      });
      return;
    }

    const accountEmail = cell(raw, index, "correo_cuenta").toLowerCase();
    if (!service || !accountEmail) {
      rows.push({
        ...base,
        phone: phoneCheck.phone,
        dueDate,
        accountEmail,
        ok: false,
        error: "Falta el servicio o el correo de la cuenta.",
      });
      return;
    }
    const accountKey = `${nameKey(service)}|${accountEmail}`;
    let account = accountByKey.get(accountKey);
    let pendingAccount = Boolean(account?.id.startsWith("new:"));
    if (!account) {
      const listed = catalogByKey.get(nameKey(service));
      pendingAccount = true;
      if (!listed) {
        missingServices.set(nameKey(service), { name: service });
      }
      missingAccounts.set(accountKey, {
        service: listed?.name || service,
        email: accountEmail,
        serviceReady: Boolean(listed),
      });
      account = {
        id: `new:${accountKey}`,
        service: listed?.name || service,
        email: accountEmail,
        price: listed?.price ?? 0,
        seats: 0,
        // Si el servicio aún no existe, el cupo se confirma al guardar.
        maxSeats: listed?.maxSeats ?? 50,
        phones: new Set(),
      };
      accountByKey.set(accountKey, account);
    }
    const dup = `${account.id}|${phoneCheck.phone}`;
    if (account.phones.has(phoneCheck.phone) || seen.has(dup)) {
      rows.push({
        ...base,
        phone: phoneCheck.phone,
        dueDate,
        accountEmail,
        ok: false,
        error: "Ese teléfono ya está en esa cuenta.",
      });
      return;
    }
    const used = account.seats + (pendingSeats.get(account.id) ?? 0);
    if (used >= account.maxSeats) {
      rows.push({
        ...base,
        phone: phoneCheck.phone,
        dueDate,
        accountEmail,
        ok: false,
        error: `La cuenta ya está llena (${account.maxSeats} cupos).`,
      });
      return;
    }
    pendingSeats.set(account.id, (pendingSeats.get(account.id) ?? 0) + 1);
    seen.add(dup);
    rows.push({
      line,
      ok: !pendingAccount,
      error: pendingAccount
        ? catalogByKey.has(nameKey(service))
          ? "Falta la clave de esta cuenta. Escríbela abajo."
          : "Falta crear este servicio y escribir la clave de la cuenta."
        : undefined,
      name,
      phone: phoneCheck.phone,
      service: account.service,
      amount: account.price || undefined,
      dueDate,
      accountEmail,
      accountId: pendingAccount ? undefined : account.id,
      pendingAccount: pendingAccount || undefined,
    });
  });

  return {
    ok: true,
    rows,
    missingAccounts: [...missingAccounts.values()],
    missingServices: [...missingServices.values()],
  };
}
