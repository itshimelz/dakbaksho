CREATE INDEX IF NOT EXISTS "idx_contact_req_requester_target_status"
  ON "contact_requests" ("requester_user_id", "target_user_id", "status", "responded_at");
