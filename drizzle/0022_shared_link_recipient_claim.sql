ALTER TABLE "shared_letter_links"
  ADD COLUMN IF NOT EXISTS "claimed_token_hash" text;
