-- Mes gratis al registrarse: fin de la prueba por comercio.
ALTER TABLE "Business"
  ADD COLUMN IF NOT EXISTS "trialEndsAt" TIMESTAMP(3);
