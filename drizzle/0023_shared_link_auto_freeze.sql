ALTER TABLE "shared_letter_links" ADD COLUMN IF NOT EXISTS "frozen_at" timestamp with time zone;
