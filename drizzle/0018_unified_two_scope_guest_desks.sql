CREATE TABLE IF NOT EXISTS "guest_desks" (
  "desk_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "token_hash" text NOT NULL UNIQUE,
  "claimed_by_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "guest_desks" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "letters"
  ADD COLUMN IF NOT EXISTS "sender_guest_desk_id" uuid REFERENCES "guest_desks"("desk_id") ON DELETE SET NULL;

ALTER TABLE "letters"
  ADD COLUMN IF NOT EXISTS "recipient_guest_desk_id" uuid REFERENCES "guest_desks"("desk_id") ON DELETE SET NULL;

ALTER TABLE "letters"
  ADD COLUMN IF NOT EXISTS "is_anonymous" boolean DEFAULT false NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_letters_sender_guest_desk_sent"
  ON "letters" ("sender_guest_desk_id", "sent_at")
  WHERE "sender_guest_desk_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_letters_recipient_guest_desk_sent"
  ON "letters" ("recipient_guest_desk_id", "sent_at")
  WHERE "recipient_guest_desk_id" IS NOT NULL;

UPDATE "letters"
SET "is_anonymous" = true
WHERE "is_anonymous" = false
  AND (
    "sender_city_slug" = 'undisclosed'
    OR ("sender_type" = 'ANONYMOUS' AND "sender_user_id" IS NOT NULL)
  );

INSERT INTO "guest_desks" ("token_hash", "created_at", "last_seen_at")
SELECT
  "anon_reply_token_hash",
  MIN("sent_at"),
  MAX("sent_at")
FROM "letters"
WHERE "anon_reply_token_hash" IS NOT NULL
  AND "sender_user_id" IS NULL
GROUP BY "anon_reply_token_hash"
ON CONFLICT ("token_hash") DO NOTHING;

UPDATE "letters" l
SET "sender_guest_desk_id" = gd."desk_id"
FROM "guest_desks" gd
WHERE l."anon_reply_token_hash" = gd."token_hash"
  AND l."sender_user_id" IS NULL
  AND l."sender_guest_desk_id" IS NULL;

UPDATE "letters" r
SET "recipient_guest_desk_id" = o."sender_guest_desk_id"
FROM "letters" o
WHERE r."reply_to_letter_id" = o."letter_id"
  AND r."recipient_user_id" IS NULL
  AND r."recipient_guest_desk_id" IS NULL
  AND o."sender_guest_desk_id" IS NOT NULL;
