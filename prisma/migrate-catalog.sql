CREATE TABLE IF NOT EXISTS "ServiceCatalog" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "nameKey" TEXT NOT NULL,
  "price" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ServiceCatalog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ServiceCatalog_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "ServiceCatalog_businessId_nameKey_key" ON "ServiceCatalog"("businessId", "nameKey");

INSERT INTO "ServiceCatalog" ("id", "businessId", "name", "nameKey", "price", "updatedAt")
SELECT gen_random_uuid()::text, g."businessId", g."name", lower(trim(g."name")), g."price", NOW()
FROM (
  SELECT DISTINCT ON ("businessId", lower(trim("service")))
    "businessId", trim("service") AS "name", "price"
  FROM "SharedAccount"
  ORDER BY "businessId", lower(trim("service")), "createdAt"
) g
ON CONFLICT ("businessId", "nameKey") DO NOTHING;