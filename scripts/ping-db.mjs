import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;

const connectionString = process.env.DATABASE_URL;
console.log("DATABASE_URL set?", Boolean(connectionString));
if (!connectionString) {
  console.error("Missing DATABASE_URL (usa: node --env-file=.env.local scripts/ping-db.mjs)");
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaNeon({ connectionString }),
});

try {
  const admins = await prisma.platformAdmin.findMany({
    select: { username: true, id: true },
  });
  console.log("OK admins", JSON.stringify(admins));
  console.log("businesses", await prisma.business.count());
} catch (e) {
  console.error("ERR", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
