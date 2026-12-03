/**
 * Prueba de punta a punta del flujo de servicios digitales contra el servidor local.
 * Uso: node --env-file=.env.local scripts/e2e-servicios.mjs
 * Crea un comercio temporal y lo borra al final.
 */
import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
const prisma = new PrismaClient({
  adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }),
});

const BASE = process.env.BASE_URL || "http://localhost:3000";

function jar() {
  const cookies = new Map();
  return {
    async req(path, init = {}) {
      const headers = { "Content-Type": "application/json", ...(init.headers || {}) };
      if (cookies.size) {
        headers.cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join("; ");
      }
      const res = await fetch(BASE + path, { ...init, headers });
      for (const c of res.headers.getSetCookie?.() ?? []) {
        const [pair] = c.split(";");
        const idx = pair.indexOf("=");
        const k = pair.slice(0, idx);
        const v = pair.slice(idx + 1);
        if (v) cookies.set(k, v);
        else cookies.delete(k);
      }
      let body = null;
      try {
        body = await res.json();
      } catch {}
      return { status: res.status, body };
    },
  };
}

let failed = 0;
function check(label, cond, extra) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? "  " + JSON.stringify(extra) : ""}`);
  if (!cond) failed += 1;
}

function vetDate(offsetDays) {
  const vet = new Date(Date.now() - 4 * 60 * 60 * 1000);
  const d = new Date(Date.UTC(vet.getUTCFullYear(), vet.getUTCMonth(), vet.getUTCDate() + offsetDays));
  return d.toISOString().slice(0, 10);
}

const admin = jar();
const biz = jar();
const email = `e2e${Date.now()}@salda.test`;
let businessId;

try {
  let r = await admin.req("/api/admin/auth/login", {
    method: "POST",
    body: JSON.stringify({ username: "root", password: process.env.PLATFORM_ADMIN_PASSWORD }),
  });
  check("admin login", r.body?.ok, r.body);

  r = await biz.req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name: "E2E Servicios", email, password: "Prueba1234x", planId: "streaming" }),
  });
  check("registro queda pendiente", r.body?.ok && r.body.pending, r.body?.error);
  businessId = r.body?.business?.id;

  r = await biz.req("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password: "Prueba1234x" }),
  });
  check("login bloqueado mientras está pendiente", r.status === 403, r.body?.code);

  r = await admin.req(`/api/admin/businesses/${businessId}`, {
    method: "PATCH",
    body: JSON.stringify({ action: "activate", days: 30, planId: "streaming" }),
  });
  check("admin activa + plan servicios", r.body?.ok, r.body);

  r = await biz.req("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password: "Prueba1234x" }),
  });
  check("login ok tras activar", r.body?.ok, r.body?.error);

  // CASO 1
  r = await biz.req("/api/accounts", {
    method: "POST",
    body: JSON.stringify({ service: "Netflix", email: "cuenta@netflix.test", password: "ClaveVieja1" }),
  });
  check("caso 1: servicio creado", r.body?.ok, r.body);
  const accountId = r.body?.account?.id;

  const mk = async (name, phone, due, amount = "") => {
    const x = await biz.req(`/api/accounts/${accountId}/members`, {
      method: "POST",
      body: JSON.stringify({ name, phone, dueDate: due, amount }),
    });
    return x.body?.member;
  };

  const ana = await mk("Ana", "584121111111", vetDate(10));
  const pedro = await mk("Pedro", "584122222222", vetDate(-3));
  const hoy = await mk("Hoy", "584123333333", vetDate(0));
  const manana = await mk("Manana", "584124444444", vetDate(1), "5");
  const ayer = await mk("Ayer", "584125555555", vetDate(-1));

  r = await biz.req("/api/accounts");
  const members = r.body?.accounts?.[0]?.members ?? [];
  const st = (n) => members.find((m) => m.name === n)?.status;
  check("estados: Ana verde", st("Ana") === "ok", st("Ana"));
  check("estados: mañana = por vencer (verde)", st("Manana") === "pronto", st("Manana"));
  check("estados: vence hoy = rojo", st("Hoy") === "debe", st("Hoy"));
  check("estados: vencido = rojo", st("Pedro") === "debe", st("Pedro"));
  check("listado no expone la clave", r.body?.accounts?.[0]?.password === undefined);

  // CASO 3: editar clave no envía nada
  const quota0 = (await biz.req("/api/workspace")).body?.waUsed;
  r = await biz.req(`/api/accounts/${accountId}`, {
    method: "PATCH",
    body: JSON.stringify({ email: "cuenta@netflix.test", password: "ClaveNueva2" }),
  });
  check("caso 3: credentialsChanged=true", r.body?.credentialsChanged === true, r.body);
  const quota1 = (await biz.req("/api/workspace")).body?.waUsed;
  check("caso 3: no se envía WhatsApp ni se cobra cupo solo por guardar", quota0 === quota1, { quota0, quota1 });

  r = await biz.req(`/api/accounts/${accountId}`, {
    method: "PATCH",
    body: JSON.stringify({ email: "cuenta@netflix.test" }),
  });
  check("caso 3: sin cambios => credentialsChanged=false", r.body?.credentialsChanged === false);

  // CASO 4
  r = await biz.req(`/api/accounts/${accountId}/members/${ana.id}`, {
    method: "PATCH",
    body: JSON.stringify({ name: "Ana Maria", phone: "58412 111-1111" }),
  });
  check("caso 4: editar nombre y número", r.body?.ok && r.body.member.name === "Ana Maria" && r.body.member.phone === "584121111111", r.body);

  // CASO 7
  r = await biz.req(`/api/accounts/${accountId}/members/${pedro.id}`, {
    method: "PATCH",
    body: JSON.stringify({ dueDate: vetDate(-1) }),
  });
  check("caso 7: fecha vencida sigue en rojo (sin modal)", r.body?.ok && r.body.renewed === false && r.body.stillOverdue === true, r.body);

  r = await biz.req(`/api/accounts/${accountId}/members/${pedro.id}`, {
    method: "PATCH",
    body: JSON.stringify({ dueDate: vetDate(20) }),
  });
  check("caso 7: rojo -> verde => renewed=true", r.body?.renewed === true, r.body);

  r = await biz.req(`/api/accounts/${accountId}/members/${ana.id}`, {
    method: "PATCH",
    body: JSON.stringify({ dueDate: vetDate(15) }),
  });
  check("caso 7: verde editando fecha => renewed=false (sin modal)", r.body?.ok && r.body.renewed === false, r.body);

  // Envío de credenciales
  r = await biz.req(`/api/accounts/${accountId}/send-credentials`, {
    method: "POST",
    body: JSON.stringify({ memberId: hoy.id }),
  });
  check("credenciales: rojo rechazado", r.status === 409, r.body?.error);

  r = await biz.req(`/api/accounts/${accountId}/send-credentials`, {
    method: "POST",
    body: JSON.stringify({ memberId: pedro.id }),
  });
  check("credenciales: renovado recibe link wa.me", r.body?.ok && (r.body.waMeUrl || r.body.mode === "automatic"), { mode: r.body?.mode });
  const waUrl = r.body?.waMeUrl ?? "";
  check("credenciales: mensaje incluye clave vigente", decodeURIComponent(waUrl).includes("ClaveNueva2"));

  const quota2 = (await biz.req("/api/workspace")).body?.waUsed;
  check("cupo: 1 persona = 1 envío", quota2 === quota1 + 1, { quota1, quota2 });

  // CASO 6: avisos de pago
  r = await biz.req("/api/reminders");
  check("avisos: disponibles (hora VET >= 12)", r.body?.ok, { available: r.body?.available });
  const rem = r.body?.reminders ?? [];
  const kindOf = (n) => rem.find((x) => x.name === n)?.kind;
  check("avisos: 1 día antes", kindOf("Manana") === "before", kindOf("Manana"));
  check("avisos: el mismo día", kindOf("Hoy") === "due", kindOf("Hoy"));
  check("avisos: 1 día después", kindOf("Ayer") === "after", kindOf("Ayer"));
  check("avisos: sin aviso fuera de esos 3 días", !kindOf("Ana Maria") && !kindOf("Pedro"));

  r = await biz.req("/api/reminders/send", {
    method: "POST",
    body: JSON.stringify({ memberId: manana.id }),
  });
  check("avisos: envío ok", r.body?.ok, r.body?.error);
  r = await biz.req("/api/reminders/send", {
    method: "POST",
    body: JSON.stringify({ memberId: manana.id }),
  });
  check("avisos: no se repite el mismo aviso", r.status === 409, r.body?.error);
  r = await biz.req("/api/reminders/send", {
    method: "POST",
    body: JSON.stringify({ memberId: ana.id }),
  });
  check("avisos: persona sin aviso hoy rechazada", r.status === 404);

  const quota3 = (await biz.req("/api/workspace")).body?.waUsed;
  check("cupo: aviso de pago cuenta 1", quota3 === quota2 + 1, { quota2, quota3 });

  // CASO 5
  r = await biz.req(`/api/accounts/${accountId}/members/${ayer.id}`, { method: "DELETE" });
  check("caso 5: eliminar devuelve nombre", r.body?.ok && r.body.removedName === "Ayer", r.body);

  // Aislamiento: otro comercio no puede tocar estos datos
  const other = jar();
  r = await other.req(`/api/accounts/${accountId}/send-credentials`, {
    method: "POST",
    body: JSON.stringify({ memberId: ana.id }),
  });
  check("seguridad: sin sesión => 401", r.status === 401, r.status);
} catch (e) {
  console.error("ERROR en el test:", e);
  failed += 1;
} finally {
  if (businessId) {
    await prisma.business.delete({ where: { id: businessId } }).catch(() => undefined);
    console.log("limpieza: comercio de prueba eliminado");
  }
  await prisma.$disconnect();
}

console.log(failed === 0 ? "\nTODO OK" : `\n${failed} FALLOS`);
process.exitCode = failed === 0 ? 0 : 1;
