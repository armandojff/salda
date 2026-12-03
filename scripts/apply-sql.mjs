/**
 * Aplica un archivo .sql a Neon por WebSocket (funciona aunque el puerto 5432 esté bloqueado).
 * Uso: node --env-file=.env.local scripts/apply-sql.mjs prisma/migrate-reminders.sql
 */
import { Pool, neonConfig } from "@neondatabase/serverless";
import { readFileSync } from "node:fs";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

const file = process.argv[2];
if (!file) {
  console.error("Indica el archivo .sql");
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
try {
  await pool.query(readFileSync(file, "utf8"));
  console.log("OK aplicado:", file);
} catch (e) {
  console.error("ERR", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
