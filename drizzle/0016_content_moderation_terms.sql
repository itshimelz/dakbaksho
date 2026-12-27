CREATE TABLE IF NOT EXISTS "content_moderation_terms" (
  "term_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "term" text NOT NULL,
  "normalized_term" text NOT NULL UNIQUE,
  "category" text DEFAULT 'SLANG' NOT NULL,
  "match_mode" text DEFAULT 'WORD' NOT NULL,
  "scope" text DEFAULT 'ALL' NOT NULL,
  "severity" text DEFAULT 'BLOCK' NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "notes" text,
  "created_by_email" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_moderation_terms_active_scope"
  ON "content_moderation_terms" ("is_active", "scope");

CREATE INDEX IF NOT EXISTS "idx_moderation_terms_category"
  ON "content_moderation_terms" ("category", "is_active");

ALTER TABLE "content_moderation_terms" ENABLE ROW LEVEL SECURITY;
