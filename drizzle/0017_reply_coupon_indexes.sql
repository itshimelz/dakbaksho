CREATE INDEX IF NOT EXISTS "idx_letters_anon_reply_token_hash"
  ON "letters" ("anon_reply_token_hash")
  WHERE "anon_reply_token_hash" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_letters_reply_to_letter_id"
  ON "letters" ("reply_to_letter_id")
  WHERE "reply_to_letter_id" IS NOT NULL;
