/**
 * Crea/actualiza el usuario maestro (PlatformAdmin).
 * Uso: node --env-file=.env.local scripts/seed-admin.mjs
 *
 * Variables:
 *   PLATFORM_ADMIN_USERNAME (default: root)
 *   PLATFORM_ADMIN_PASSWORD (obligatoria)
 *   PLATFORM_ADMIN_NAME (default: Root)
 */
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const username = (process.env.PLATFORM_ADMIN_USERNAME || "root").trim().toLowerCase();
const password = process.env.PLATFORM_ADMIN_PASSWORD;
const name = process.env.PLATFORM_ADMIN_NAME || "Root";

if (!password || password.length < 8) {
  console.error("Define PLATFORM_ADMIN_PASSWORD (mín. 8) en el entorno / .env.local");
  process.exit(1);
}

const passwordHash = await bcrypt.hash(password, 12);

const admin = await prisma.platformAdmin.upsert({
  where: { username },
  create: { username, passwordHash, name },
  update: { passwordHash, name },
});

console.log(`Admin listo: ${admin.username} (${admin.id})`);
await prisma.$disconnect();
