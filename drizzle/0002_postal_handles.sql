ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "handle_canonical" text;
CREATE UNIQUE INDEX IF NOT EXISTS "users_handle_canonical_unique" ON "users" ("handle_canonical");

CREATE TABLE IF NOT EXISTS "postal_handles" (
  "handle_canonical" text PRIMARY KEY NOT NULL,
  "handle" text NOT NULL UNIQUE,
  "kind" text NOT NULL CHECK ("kind" IN ('PROVISIONAL', 'ACTIVE', 'RESERVED', 'BANNED')),
  "owner_user_id" text REFERENCES "users"("id") ON DELETE SET NULL,
  "guest_session_hash" text,
  "expires_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "postal_handles_format_chk" CHECK ("handle" ~ '^[a-z0-9](?:[a-z0-9._-]{1,28}[a-z0-9])$')
);

CREATE INDEX IF NOT EXISTS "idx_postal_handles_owner" ON "postal_handles" ("owner_user_id");
CREATE INDEX IF NOT EXISTS "idx_postal_handles_guest" ON "postal_handles" ("guest_session_hash");
CREATE INDEX IF NOT EXISTS "idx_postal_handles_kind_expires" ON "postal_handles" ("kind", "expires_at");

ALTER TABLE "letters" ADD COLUMN IF NOT EXISTS "sender_postal_address" text;
ALTER TABLE "letters" ADD COLUMN IF NOT EXISTS "recipient_postal_address" text;
ALTER TABLE "letters" ADD COLUMN IF NOT EXISTS "sender_guest_session_hash" text;

CREATE INDEX IF NOT EXISTS "idx_letters_recipient_postal_addr" ON "letters" ("recipient_postal_address", "delivery_state");
CREATE INDEX IF NOT EXISTS "idx_letters_sender_guest" ON "letters" ("sender_guest_session_hash");

ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "postal_address" text;

CREATE OR REPLACE FUNCTION enforce_immutable_user_handle()
RETURNS trigger AS $$
BEGIN
  IF OLD.handle IS NOT NULL AND NEW.handle IS DISTINCT FROM OLD.handle THEN
    RAISE EXCEPTION 'User postal handle is permanent and cannot be renamed';
  END IF;
  IF OLD.handle_canonical IS NOT NULL AND NEW.handle_canonical IS DISTINCT FROM OLD.handle_canonical THEN
    RAISE EXCEPTION 'User canonical postal handle is permanent and cannot be renamed';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_immutable_handle ON "users";
CREATE TRIGGER trg_users_immutable_handle
  BEFORE UPDATE ON "users"
  FOR EACH ROW
  EXECUTE FUNCTION enforce_immutable_user_handle();

INSERT INTO "postal_handles" ("handle_canonical", "handle", "kind")
VALUES
  ('postmaster', 'postmaster', 'RESERVED'),
  ('abuse', 'abuse', 'RESERVED'),
  ('hostmaster', 'hostmaster', 'RESERVED'),
  ('webmaster', 'webmaster', 'RESERVED'),
  ('admin', 'admin', 'RESERVED'),
  ('administrator', 'administrator', 'RESERVED'),
  ('root', 'root', 'RESERVED'),
  ('sysadmin', 'sysadmin', 'RESERVED'),
  ('security', 'security', 'RESERVED'),
  ('sec', 'sec', 'RESERVED'),
  ('noc', 'noc', 'RESERVED'),
  ('dns', 'dns', 'RESERVED'),
  ('mail', 'mail', 'RESERVED'),
  ('mailerdaemon', 'mailer-daemon', 'RESERVED'),
  ('noreply', 'no-reply', 'RESERVED'),
  ('donotreply', 'do-not-reply', 'RESERVED'),
  ('bounce', 'bounce', 'RESERVED'),
  ('bounces', 'bounces', 'RESERVED'),
  ('daemon', 'daemon', 'RESERVED'),
  ('nobody', 'nobody', 'RESERVED'),
  ('www', 'www', 'RESERVED'),
  ('ftp', 'ftp', 'RESERVED'),
  ('smtp', 'smtp', 'RESERVED'),
  ('imap', 'imap', 'RESERVED'),
  ('pop', 'pop', 'RESERVED'),
  ('pop3', 'pop3', 'RESERVED'),
  ('mx', 'mx', 'RESERVED'),
  ('spf', 'spf', 'RESERVED'),
  ('dkim', 'dkim', 'RESERVED'),
  ('dmarc', 'dmarc', 'RESERVED'),
  ('1886', '1886', 'RESERVED'),
  ('1886post', '1886post', 'RESERVED'),
  ('postal', 'postal', 'RESERVED'),
  ('postaldesk', 'postaldesk', 'RESERVED'),
  ('postdesk', 'postdesk', 'RESERVED'),
  ('desk', 'desk', 'RESERVED'),
  ('gpo', 'gpo', 'RESERVED'),
  ('dhakagpo', 'dhakagpo', 'RESERVED'),
  ('dispatch', 'dispatch', 'RESERVED'),
  ('courier', 'courier', 'RESERVED'),
  ('steamer', 'steamer', 'RESERVED'),
  ('telegraph', 'telegraph', 'RESERVED'),
  ('royalmail', 'royalmail', 'RESERVED'),
  ('imperialpost', 'imperialpost', 'RESERVED'),
  ('support', 'support', 'RESERVED'),
  ('help', 'help', 'RESERVED'),
  ('helpdesk', 'helpdesk', 'RESERVED'),
  ('contact', 'contact', 'RESERVED'),
  ('info', 'info', 'RESERVED'),
  ('hello', 'hello', 'RESERVED'),
  ('team', 'team', 'RESERVED'),
  ('staff', 'staff', 'RESERVED'),
  ('official', 'official', 'RESERVED'),
  ('verified', 'verified', 'RESERVED'),
  ('system', 'system', 'RESERVED'),
  ('bot', 'bot', 'RESERVED'),
  ('api', 'api', 'RESERVED'),
  ('app', 'app', 'RESERVED'),
  ('auth', 'auth', 'RESERVED'),
  ('login', 'login', 'RESERVED'),
  ('logout', 'logout', 'RESERVED'),
  ('signup', 'signup', 'RESERVED'),
  ('signin', 'signin', 'RESERVED'),
  ('register', 'register', 'RESERVED'),
  ('account', 'account', 'RESERVED'),
  ('accounts', 'accounts', 'RESERVED'),
  ('profile', 'profile', 'RESERVED'),
  ('settings', 'settings', 'RESERVED'),
  ('billing', 'billing', 'RESERVED'),
  ('payments', 'payments', 'RESERVED'),
  ('legal', 'legal', 'RESERVED'),
  ('privacy', 'privacy', 'RESERVED'),
  ('terms', 'terms', 'RESERVED'),
  ('tos', 'tos', 'RESERVED'),
  ('dmca', 'dmca', 'RESERVED'),
  ('press', 'press', 'RESERVED'),
  ('media', 'media', 'RESERVED'),
  ('news', 'news', 'RESERVED'),
  ('status', 'status', 'RESERVED'),
  ('alerts', 'alerts', 'RESERVED'),
  ('notifications', 'notifications', 'RESERVED'),
  ('notices', 'notices', 'RESERVED'),
  ('inbox', 'inbox', 'RESERVED'),
  ('transit', 'transit', 'RESERVED'),
  ('keepsakes', 'keepsakes', 'RESERVED'),
  ('atlas', 'atlas', 'RESERVED'),
  ('letterbox', 'letterbox', 'RESERVED'),
  ('anonymous', 'anonymous', 'RESERVED'),
  ('anon', 'anon', 'RESERVED'),
  ('unknown', 'unknown', 'RESERVED'),
  ('guest', 'guest', 'RESERVED'),
  ('demo', 'demo', 'RESERVED'),
  ('test', 'test', 'RESERVED'),
  ('dev', 'dev', 'RESERVED'),
  ('staging', 'staging', 'RESERVED'),
  ('prod', 'prod', 'RESERVED'),
  ('null', 'null', 'RESERVED'),
  ('undefined', 'undefined', 'RESERVED'),
  ('me', 'me', 'RESERVED'),
  ('self', 'self', 'RESERVED'),
  ('you', 'you', 'RESERVED'),
  ('everyone', 'everyone', 'RESERVED'),
  ('all', 'all', 'RESERVED')
ON CONFLICT ("handle_canonical") DO NOTHING;
