-- Standard UTC quota resets (admin on-demand all-user & per-user) + privacy-safe open insights

CREATE TABLE IF NOT EXISTS shared_link_quota_resets (
  reset_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (scope IN ('ALL', 'USER')),
  target_user_id text REFERENCES users(id) ON DELETE CASCADE,
  reset_by_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason text,
  reset_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shared_link_quota_resets_scope_at
  ON shared_link_quota_resets (scope, reset_at DESC);

CREATE INDEX IF NOT EXISTS idx_shared_link_quota_resets_target_at
  ON shared_link_quota_resets (target_user_id, reset_at DESC)
  WHERE target_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS shared_letter_link_opens (
  open_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id uuid NOT NULL REFERENCES shared_letter_links(link_id) ON DELETE CASCADE,
  visitor_hash text NOT NULL,
  device_type text NOT NULL DEFAULT 'unknown',
  country_code text,
  city text,
  is_first_open boolean NOT NULL DEFAULT false,
  opened_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shared_link_opens_link_at
  ON shared_letter_link_opens (link_id, opened_at DESC);

CREATE INDEX IF NOT EXISTS idx_shared_link_opens_link_visitor
  ON shared_letter_link_opens (link_id, visitor_hash, opened_at DESC);
