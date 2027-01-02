CREATE TABLE IF NOT EXISTS "email_control_settings" (
  "id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
  "email_sending_enabled" boolean DEFAULT true NOT NULL,
  "verification_enabled" boolean DEFAULT true NOT NULL,
  "password_reset_enabled" boolean DEFAULT true NOT NULL,
  "welcome_enabled" boolean DEFAULT true NOT NULL,
  "require_verified_email" boolean DEFAULT false NOT NULL,
  "daily_send_cap" integer DEFAULT 85 NOT NULL,
  "cooldown_seconds" integer DEFAULT 60 NOT NULL,
  "hourly_per_email_cap" integer DEFAULT 3 NOT NULL,
  "hourly_per_ip_cap" integer DEFAULT 5 NOT NULL,
  "blocked_domains" text[] DEFAULT ARRAY[]::text[] NOT NULL,
  "updated_by_user_id" text,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

INSERT INTO "email_control_settings" ("id")
VALUES ('default')
ON CONFLICT ("id") DO NOTHING;

CREATE TABLE IF NOT EXISTS "email_delivery_logs" (
  "log_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "purpose" text NOT NULL,
  "status" text NOT NULL,
  "recipient_masked" text NOT NULL,
  "recipient_hash" text NOT NULL,
  "ip_hash" text,
  "reason" text,
  "resend_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_email_delivery_logs_created_at"
  ON "email_delivery_logs" ("created_at" DESC);

CREATE INDEX IF NOT EXISTS "idx_email_delivery_logs_purpose_status_created"
  ON "email_delivery_logs" ("purpose", "status", "created_at" DESC);

ALTER TABLE "email_control_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "email_delivery_logs" ENABLE ROW LEVEL SECURITY;
