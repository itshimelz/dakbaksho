ALTER TABLE "public"."users"
  ADD COLUMN IF NOT EXISTS "name_visibility" text DEFAULT 'ONLY_ME' NOT NULL;
