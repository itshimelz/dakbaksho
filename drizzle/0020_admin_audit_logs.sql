CREATE TABLE IF NOT EXISTS "admin_audit_logs" (
  "audit_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "actor_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
  "actor_email" text NOT NULL,
  "actor_role" text NOT NULL,
  "action" text NOT NULL,
  "target_type" text NOT NULL,
  "target_id" text,
  "summary" text NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_admin_audit_logs_created_at"
  ON "admin_audit_logs" ("created_at" DESC);

CREATE INDEX IF NOT EXISTS "idx_admin_audit_logs_actor_email"
  ON "admin_audit_logs" ("actor_email", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "idx_admin_audit_logs_target"
  ON "admin_audit_logs" ("target_type", "target_id");

ALTER TABLE "admin_audit_logs" ENABLE ROW LEVEL SECURITY;
