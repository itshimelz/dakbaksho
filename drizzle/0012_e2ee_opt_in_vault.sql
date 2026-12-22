ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "e2ee_enabled" boolean NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "key_history" jsonb NOT NULL DEFAULT '[]'::jsonb;
UPDATE "users" SET "e2ee_enabled" = true WHERE "public_key_jwk" IS NOT NULL;
