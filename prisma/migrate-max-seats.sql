-- Cupos máximos por cuenta según el servicio base del catálogo.
ALTER TABLE "ServiceCatalog"
  ADD COLUMN IF NOT EXISTS "maxSeats" INTEGER NOT NULL DEFAULT 5;
