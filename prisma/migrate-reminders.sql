-- Avisos de pago de servicios digitales (ejecutar en Neon si no usas prisma db push)

DO $$ BEGIN
  CREATE TYPE "ReminderKind" AS ENUM ('before', 'due', 'after');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "ReminderLog" (
  "id" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "kind" "ReminderKind" NOT NULL,
  "forDate" DATE NOT NULL,
  "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReminderLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ReminderLog_memberId_kind_forDate_key"
  ON "ReminderLog"("memberId", "kind", "forDate");

DO $$ BEGIN
  ALTER TABLE "ReminderLog"
    ADD CONSTRAINT "ReminderLog_memberId_fkey"
    FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
