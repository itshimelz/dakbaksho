CREATE TABLE IF NOT EXISTS "postal_prompts" (
  "prompt_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "lang" text NOT NULL,
  "kind" text NOT NULL,
  "mood" text NOT NULL,
  "body" text NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_postal_prompts_lang_kind_active"
  ON "postal_prompts" ("lang", "kind", "is_active");

ALTER TABLE "postal_prompts" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "postal_prompts_public_read" ON "postal_prompts";
CREATE POLICY "postal_prompts_public_read" ON "postal_prompts"
  FOR SELECT TO anon, authenticated USING ("is_active" = true);
