ALTER TABLE "letters"
  ADD COLUMN IF NOT EXISTS "hide_destination" boolean DEFAULT false NOT NULL;

UPDATE "letters"
SET "hide_destination" = true
WHERE "hide_destination" = false
  AND "recipient_city_slug" = 'undisclosed';
