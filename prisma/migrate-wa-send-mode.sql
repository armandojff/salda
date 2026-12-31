-- Forma de enviar WhatsApp elegida por cada comercio (automatic | manual).
ALTER TABLE "Business"
  ADD COLUMN IF NOT EXISTS "waSendMode" TEXT;
