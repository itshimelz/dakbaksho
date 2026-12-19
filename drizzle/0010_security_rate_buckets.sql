CREATE TABLE IF NOT EXISTS "security_rate_buckets" (
  "bucket_key" text PRIMARY KEY NOT NULL,
  "hit_count" integer NOT NULL DEFAULT 1,
  "reset_at" timestamp with time zone NOT NULL
);
CREATE INDEX IF NOT EXISTS "security_rate_buckets_reset_idx" ON "security_rate_buckets" ("reset_at");
ALTER TABLE "security_rate_buckets" ENABLE ROW LEVEL SECURITY;
