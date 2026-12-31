import { NextResponse } from "next/server";
import { requireBusiness } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  computeMemberStatus,
  computePaymentStatus,
  todayInVenezuela,
} from "@/lib/payment-status";
import {
  isMonth,
  monthKey,
  monthStart,
  round2,
  shiftMonth,
  type RenewalsDashboard,
  type ServiceSummary,
} from "@/lib/renewals";
import { loadGuide } from "@/lib/guide";
import { nameKey } from "@/lib/service-catalog";

const MAX_GROUPS = 6;
const OTHERS = "__otros__";

async function loadClients(businessId: string, streaming: boolean) {
  if (streaming) {
    const members = await prisma.member.findMany({
      where: { account: { businessId } },
      select: {
        id: true,
        name: true,
        dueDate: true,
        account: { select: { service: true, price: true } },
      },
      orderBy: { dueDate: "asc" },
    });
    return members.map((m) => ({
      id: m.id,
      name: m.name,
      service: m.account.service,
      amount: Number(m.account.price),
      dueDate: m.dueDate,
      status: computeMemberStatus(m.dueDate),
    }));
  }
  const debtors = await prisma.debtor.findMany({
    where: { businessId },
    select: { id: true, name: true, service: true, amount: true, dueDate: true },
    orderBy: { dueDate: "asc" },
  });
  return debtors.map((d) => ({
    ...d,
    amount: Number(d.amount),
    status: computePaymentStatus(d.dueDate),
  }));
}

/** Resumen de cobros de un mes (`?month=YYYY-MM`, por defecto el actual). */
export async function GET(request: Request) {
  const auth = await requireBusiness();
  if ("error" in auth) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }
  const businessId = auth.business.id;

  const today = todayInVenezuela();
  const currentMonth = monthKey(today);
  const asked = new URL(request.url).searchParams.get("month");
  const month = isMonth(asked) && asked <= currentMonth ? asked : currentMonth;
  const live = month === currentMonth;
  const start = monthStart(month);
  const end = monthStart(shiftMonth(month, 1));
  const prevStart = monthStart(shiftMonth(month, -1));

  // En el mes en curso se compara contra el mes anterior hasta el mismo día.
  const sameDay = new Date(prevStart);
  sameDay.setUTCDate(today.getUTCDate() + 1);
  const prevEnd = live && sameDay < start ? sameDay : start;

  const [rows, prev, earliest, clients, guide] = await Promise.all([
    prisma.renewal.findMany({
      where: { businessId, paidOn: { gte: start, lt: end } },
      orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }],
    }),
    prisma.renewal.aggregate({
      where: { businessId, paidOn: { gte: prevStart, lt: prevEnd } },
      _sum: { amount: true },
    }),
    prisma.renewal.findFirst({
      where: { businessId },
      orderBy: { paidOn: "asc" },
      select: { paidOn: true },
    }),
    loadClients(businessId, auth.business.plan === "streaming"),
    loadGuide(businessId, auth.business.plan === "streaming", auth.business.guideDismissedAt),
  ]);

  const groups = new Map<string, ServiceSummary>();
  const group = (service: string) => {
    const key = nameKey(service);
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        name: service.trim() || "Servicio",
        collected: 0,
        count: 0,
        unitPrice: null,
        overdue: 0,
        upcoming: 0,
      };
      groups.set(key, g);
    }
    return g;
  };

  let collected = 0;
  for (const r of rows) {
    const amount = Number(r.amount);
    const g = group(r.service);
    g.unitPrice = g.count === 0 || g.unitPrice === amount ? amount : null;
    g.collected = round2(g.collected + amount);
    g.count += 1;
    collected += amount;
  }
  collected = round2(collected);

  const stats = { debe: 0, pronto: 0, ok: 0 };
  let overdue = 0;
  let upcoming = 0;
  for (const c of clients) {
    stats[c.status] += 1;
    if (!live) continue;
    if (c.status === "debe") {
      const g = group(c.service);
      g.overdue = round2(g.overdue + c.amount);
      overdue += c.amount;
    } else if (c.dueDate < end) {
      const g = group(c.service);
      g.upcoming = round2(g.upcoming + c.amount);
      upcoming += c.amount;
    }
  }

  let services = [...groups.values()].sort(
    (a, b) => b.collected - a.collected || b.overdue + b.upcoming - (a.overdue + a.upcoming),
  );
  const grouped = new Set<string>();
  if (services.length > MAX_GROUPS) {
    const rest = services.slice(MAX_GROUPS - 1);
    const others: ServiceSummary = {
      key: OTHERS,
      name: "Otros",
      collected: 0,
      count: 0,
      unitPrice: null,
      overdue: 0,
      upcoming: 0,
    };
    for (const s of rest) {
      grouped.add(s.key);
      others.collected = round2(others.collected + s.collected);
      others.count += s.count;
      others.overdue = round2(others.overdue + s.overdue);
      others.upcoming = round2(others.upcoming + s.upcoming);
    }
    services = [...services.slice(0, MAX_GROUPS - 1), others];
  }

  const prevTotal = Number(prev._sum.amount ?? 0);
  const earliestMonth = earliest ? monthKey(earliest.paidOn) : currentMonth;

  const dashboard: RenewalsDashboard = {
    month,
    currentMonth,
    firstMonth: earliestMonth < month ? earliestMonth : month,
    collected,
    count: rows.length,
    overdue: round2(overdue),
    upcoming: round2(upcoming),
    change: prevTotal > 0 ? Math.round(((collected - prevTotal) / prevTotal) * 100) : null,
    services,
    renewals: rows.map((r) => {
      const key = nameKey(r.service);
      return {
        id: r.id,
        name: r.clientName,
        service: r.service,
        serviceKey: grouped.has(key) ? OTHERS : key,
        amount: Number(r.amount),
        paidOn: r.paidOn.toISOString().slice(0, 10),
      };
    }),
    stats,
    urgent: clients
      .filter((c) => c.status === "debe")
      .slice(0, 4)
      .map(({ id, name, service, amount, dueDate }) => ({
        id,
        name,
        service,
        amount,
        dueDate: dueDate.toISOString().slice(0, 10),
      })),
    guide,
  };

  return NextResponse.json({ ok: true, dashboard });
}
