CREATE TABLE IF NOT EXISTS "public"."contact_requests" (
  "request_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "requester_user_id" text NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "target_user_id" text NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
  "letter_id" uuid REFERENCES "public"."letters"("letter_id") ON DELETE SET NULL,
  "status" text DEFAULT 'PENDING' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "responded_at" timestamp with time zone
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_contact_req_pending_pair"
  ON "public"."contact_requests" ("requester_user_id", "target_user_id")
  WHERE "status" = 'PENDING';

CREATE INDEX IF NOT EXISTS "idx_contact_req_target_status"
  ON "public"."contact_requests" ("target_user_id", "status", "created_at");

CREATE INDEX IF NOT EXISTS "idx_contact_req_requester_status"
  ON "public"."contact_requests" ("requester_user_id", "status", "created_at");

ALTER TABLE "public"."contact_requests" ENABLE ROW LEVEL SECURITY;
