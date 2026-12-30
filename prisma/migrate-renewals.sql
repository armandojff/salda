-- Historial de renovaciones para el dashboard de cobros.
CREATE TABLE IF NOT EXISTS "Renewal" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "clientName" TEXT NOT NULL,
  "service" TEXT NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "paidOn" DATE NOT NULL,
  "previousDue" DATE NOT NULL,
  "newDue" DATE NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Renewal_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Renewal_businessId_paidOn_idx" ON "Renewal"("businessId", "paidOn");

DO $$ BEGIN
  ALTER TABLE "Renewal"
    ADD CONSTRAINT "Renewal_businessId_fkey"
    FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
