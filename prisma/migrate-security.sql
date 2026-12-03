-- Seguridad / membresía / admin maestro (ejecutar en Neon si no usas prisma db push)

CREATE TYPE "MembershipStatus" AS ENUM ('pending', 'active', 'blocked');

ALTER TABLE "Business"
  ADD COLUMN IF NOT EXISTS "status" "MembershipStatus" NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS "membershipExpiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "activatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "adminNotes" TEXT;

-- Comercios ya existentes: no bloquear demos en curso
UPDATE "Business"
SET
  "status" = 'active',
  "membershipExpiresAt" = COALESCE("membershipExpiresAt", NOW() + INTERVAL '90 days'),
  "activatedAt" = COALESCE("activatedAt", "createdAt")
WHERE "status" = 'pending' OR "membershipExpiresAt" IS NULL;

CREATE TABLE IF NOT EXISTS "PlatformAdmin" (
  "id" TEXT NOT NULL,
  "username" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlatformAdmin_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PlatformAdmin_username_key" ON "PlatformAdmin"("username");

CREATE TABLE IF NOT EXISTS "AuthAttempt" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuthAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AuthAttempt_key_kind_createdAt_idx"
  ON "AuthAttempt"("key", "kind", "createdAt");

-- Luego ejecuta también prisma/seed-admin.sql para crear el usuario root.
