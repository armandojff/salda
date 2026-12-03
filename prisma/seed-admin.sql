-- Usuario maestro root (password hasheada; no guarda texto plano).
-- Ejecutar en Neon SQL Editor DESPUÉS de migrate-security.sql

INSERT INTO "PlatformAdmin" ("id", "username", "passwordHash", "name", "createdAt", "updatedAt")
VALUES (
  'admin_root_salda_001',
  'root',
  '$2b$12$SlCCIhjx35AwnXv74JR3TeiJrh4RuP1y84/oW8IgtheEW9NoSsG9.',
  'Root',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("username") DO UPDATE
SET
  "passwordHash" = EXCLUDED."passwordHash",
  "name" = EXCLUDED."name",
  "updatedAt" = CURRENT_TIMESTAMP;
