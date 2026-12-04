-- Precio por servicio (USD) + tasa de cambio por comercio

DO $$ BEGIN
  CREATE TYPE "RateType" AS ENUM ('usd_bcv', 'eur_bcv', 'binance', 'custom');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "Business"
  ADD COLUMN IF NOT EXISTS "rateType" "RateType" NOT NULL DEFAULT 'usd_bcv',
  ADD COLUMN IF NOT EXISTS "customRate" DECIMAL(14,4);

ALTER TABLE "SharedAccount"
  ADD COLUMN IF NOT EXISTS "price" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- Servicios existentes: toma el monto más alto que ya tenían sus personas como precio del servicio.
UPDATE "SharedAccount" a
SET "price" = COALESCE((SELECT MAX(m."amount") FROM "Member" m WHERE m."accountId" = a."id"), 0)
WHERE a."price" = 0;

CREATE TABLE IF NOT EXISTS "ExchangeRate" (
  "code" TEXT NOT NULL,
  "value" DECIMAL(14,4) NOT NULL,
  "source" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExchangeRate_pkey" PRIMARY KEY ("code")
);
