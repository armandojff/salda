-- Guía de primeros pasos y mensajes de WhatsApp editables por comercio.
ALTER TABLE "Business"
  ADD COLUMN IF NOT EXISTS "guideDismissedAt" TIMESTAMP(3);

ALTER TABLE "Business"
  ADD COLUMN IF NOT EXISTS "messageTemplates" JSONB;
