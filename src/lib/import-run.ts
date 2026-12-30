import { prisma } from "@/lib/db";
import { encryptSecret } from "@/lib/crypto-secret";
import { tableFromUpload, planOf } from "@/lib/import-file";
import {
  previewRows,
  type AccountLookup,
  type CatalogLookup,
  type ImportPreviewRow,
} from "@/lib/import-clients";
import {
  ensureCatalogEntry,
  nameKey,
  parseMaxSeats,
  parsePrice,
} from "@/lib/service-catalog";
import { computeMemberStatus, computePaymentStatus } from "@/lib/payment-status";

export type ImportSetup = {
  services?: { name?: string; price?: unknown; maxSeats?: unknown }[];
  accounts?: { service?: string; email?: string; password?: string }[];
};

async function streamingContext(businessId: string) {
  const list = await prisma.sharedAccount.findMany({
    where: { businessId },
    include: {
      members: { select: { phone: true } },
    },
  });
  const catalogRows = await prisma.serviceCatalog.findMany({ where: { businessId } });
  const catalog: CatalogLookup[] = catalogRows.map((item) => ({
    name: item.name,
    price: Number(item.price),
    maxSeats: item.maxSeats,
  }));
  const seats = new Map(catalogRows.map((item) => [item.nameKey, item.maxSeats]));
  const accounts: AccountLookup[] = list.map((account) => ({
    id: account.id,
    service: account.service,
    email: account.email,
    price: Number(account.price),
    seats: account.members.length,
    maxSeats: seats.get(nameKey(account.service)) ?? 5,
    phones: new Set(account.members.map((member) => member.phone)),
  }));
  return { accounts, catalog };
}

async function previewTable(businessId: string, planName: string, table: string[][]) {
  const plan = planOf(planName);
  const existingSimple = new Set<string>();
  let accounts: AccountLookup[] = [];
  let catalog: CatalogLookup[] = [];

  if (plan === "streaming") {
    const context = await streamingContext(businessId);
    accounts = context.accounts;
    catalog = context.catalog;
  } else {
    const debtors = await prisma.debtor.findMany({
      where: { businessId },
      select: { phone: true, service: true },
    });
    for (const debtor of debtors) {
      existingSimple.add(`${debtor.phone}|${nameKey(debtor.service)}`);
    }
  }

  return previewRows(plan, table, accounts, existingSimple, catalog);
}

export async function previewImport(businessId: string, planName: string, file: File) {
  const parsed = await tableFromUpload(file);
  if (!parsed.ok) return parsed;
  return previewTable(businessId, planName, parsed.table);
}

function setupKey(service: string, email: string) {
  return `${nameKey(service)}|${email.trim().toLowerCase()}`;
}

async function applySetup(businessId: string, setup: ImportSetup) {
  for (const item of setup.services ?? []) {
    const name = item.name?.trim().slice(0, 60);
    const price = parsePrice(item.price);
    const maxSeats = parseMaxSeats(item.maxSeats);
    if (!name || price == null || maxSeats == null) {
      return {
        ok: false as const,
        error: "Para un servicio nuevo indica nombre, precio y cupos.",
      };
    }
    await ensureCatalogEntry(businessId, name, price, maxSeats);
  }

  for (const item of setup.accounts ?? []) {
    const service = item.service?.trim().slice(0, 60) ?? "";
    const email = item.email?.trim() ?? "";
    const password = item.password ?? "";
    if (!service || !email || !password) {
      return {
        ok: false as const,
        error: "Escribe la clave de cada cuenta nueva.",
      };
    }
    if (password.length > 200) {
      return { ok: false as const, error: "La clave de una cuenta es demasiado larga." };
    }

    const listed = await prisma.serviceCatalog.findUnique({
      where: { businessId_nameKey: { businessId, nameKey: nameKey(service) } },
    });
    if (!listed) {
      return {
        ok: false as const,
        error: `Primero indica el precio y los cupos de ${service}.`,
      };
    }

    const existing = await prisma.sharedAccount.findFirst({
      where: {
        businessId,
        email: { equals: email, mode: "insensitive" },
        service: { equals: listed.name, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (existing) continue;

    await prisma.sharedAccount.create({
      data: {
        businessId,
        service: listed.name,
        email,
        passwordEnc: encryptSecret(password),
        price: listed.price,
        status: "ok",
      },
    });
  }

  return { ok: true as const };
}

export async function commitImport(
  businessId: string,
  planName: string,
  file: File,
  setup: ImportSetup = {},
) {
  const parsed = await tableFromUpload(file);
  if (!parsed.ok) return parsed;

  const plan = planOf(planName);
  if (plan === "streaming") {
    const before = await previewTable(businessId, planName, parsed.table);
    if (!before.ok) return before;

    const neededAccounts = new Set(
      before.missingAccounts.map((item) => setupKey(item.service, item.email)),
    );
    const neededServices = new Set(before.missingServices.map((item) => nameKey(item.name)));
    const givenAccounts = new Set(
      (setup.accounts ?? [])
        .filter((item) => item.service && item.email && item.password)
        .map((item) => setupKey(item.service!, item.email!)),
    );
    const givenServices = new Set(
      (setup.services ?? [])
        .filter((item) => item.name && parsePrice(item.price) != null && parseMaxSeats(item.maxSeats) != null)
        .map((item) => nameKey(item.name!)),
    );

    for (const key of neededServices) {
      if (!givenServices.has(key)) {
        return {
          ok: false as const,
          error: "Hay un servicio nuevo. Indica su precio y sus cupos antes de guardar.",
        };
      }
    }
    for (const key of neededAccounts) {
      if (!givenAccounts.has(key)) {
        return {
          ok: false as const,
          error: "Hay cuentas nuevas. Escribe su clave antes de guardar.",
        };
      }
    }

    if (neededAccounts.size || neededServices.size) {
      const applied = await applySetup(businessId, setup);
      if (!applied.ok) return applied;
    }
  }

  const preview = await previewTable(businessId, planName, parsed.table);
  if (!preview.ok) return preview;

  if (preview.rows.some((row) => row.pendingAccount)) {
    return {
      ok: false as const,
      error: "Todavía falta crear una cuenta de la lista. Revisa las claves e inténtalo de nuevo.",
    };
  }

  const ready = preview.rows.filter((row) => row.ok);
  if (ready.length === 0) {
    return { ok: false as const, error: "No hay filas listas para guardar. Corrige el archivo." };
  }

  if (plan === "simple") {
    await prisma.debtor.createMany({
      data: ready.map((row) => ({
        businessId,
        name: row.name,
        phone: row.phone,
        service: row.service,
        amount: row.amount ?? 0,
        dueDate: new Date(`${row.dueDate}T00:00:00.000Z`),
        status: computePaymentStatus(new Date(`${row.dueDate}T00:00:00.000Z`)),
      })),
    });
  } else {
    await prisma.member.createMany({
      data: ready.map((row) => ({
        accountId: row.accountId!,
        name: row.name,
        phone: row.phone,
        amount: row.amount ?? 0,
        dueDate: new Date(`${row.dueDate}T00:00:00.000Z`),
        status: computeMemberStatus(new Date(`${row.dueDate}T00:00:00.000Z`)),
      })),
    });
  }

  return {
    ok: true as const,
    saved: ready.length,
    skipped: preview.rows.length - ready.length,
    rows: preview.rows as ImportPreviewRow[],
  };
}
