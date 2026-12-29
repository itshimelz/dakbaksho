CREATE TABLE IF NOT EXISTS "shared_letter_links" (
  "link_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "letter_id" uuid NOT NULL UNIQUE REFERENCES "letters"("letter_id") ON DELETE CASCADE,
  "sender_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "slug" text NOT NULL UNIQUE,
  "recipient_label" text,
  "unlock_at" timestamp with time zone,
  "opened_at" timestamp with time zone,
  "open_count" integer DEFAULT 0 NOT NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_shared_links_sender_created"
  ON "shared_letter_links" ("sender_user_id", "created_at" DESC);

ALTER TABLE "shared_letter_links" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.shared_letter_links'::regclass
      AND conname = 'shared_letter_links_open_count_check'
  ) THEN
    ALTER TABLE "shared_letter_links"
      ADD CONSTRAINT "shared_letter_links_open_count_check"
      CHECK ("open_count" >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.shared_letter_links'::regclass
      AND conname = 'shared_letter_links_slug_format_check'
  ) THEN
    ALTER TABLE "shared_letter_links"
      ADD CONSTRAINT "shared_letter_links_slug_format_check"
      CHECK (char_length("slug") = 12 AND "slug" ~ '^[A-Za-z0-9]+$');
  END IF;
END $$;
