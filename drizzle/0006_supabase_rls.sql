-- Enable Row Level Security across all public tables
ALTER TABLE "countries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gpo_offices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "accounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "verifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "postal_handles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_po_box_aliases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "letters" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "letter_route_legs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_mailbox_counters" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_blocked_senders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_philatelist_ledger" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "contacts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "outbox_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "push_subscriptions" ENABLE ROW LEVEL SECURITY;

-- Public read-only policies for 1886 geography reference tables
DROP POLICY IF EXISTS "countries_public_read" ON "countries";
CREATE POLICY "countries_public_read" ON "countries"
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "cities_public_read" ON "cities";
CREATE POLICY "cities_public_read" ON "cities"
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "gpo_offices_public_read" ON "gpo_offices";
CREATE POLICY "gpo_offices_public_read" ON "gpo_offices"
  FOR SELECT TO anon, authenticated USING (true);

-- Tenant-isolated policies using (select auth.uid())::text for Supabase Auth compatibility
DROP POLICY IF EXISTS "users_self_select" ON "users";
CREATE POLICY "users_self_select" ON "users"
  FOR SELECT TO authenticated USING (id = (select auth.uid())::text);

DROP POLICY IF EXISTS "user_po_box_aliases_owner" ON "user_po_box_aliases";
CREATE POLICY "user_po_box_aliases_owner" ON "user_po_box_aliases"
  FOR SELECT TO authenticated USING (user_id = (select auth.uid())::text);

DROP POLICY IF EXISTS "letters_participant_select" ON "letters";
CREATE POLICY "letters_participant_select" ON "letters"
  FOR SELECT TO authenticated USING (
    sender_user_id = (select auth.uid())::text
    OR recipient_user_id = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "user_mailbox_counters_owner" ON "user_mailbox_counters";
CREATE POLICY "user_mailbox_counters_owner" ON "user_mailbox_counters"
  FOR SELECT TO authenticated USING (user_id = (select auth.uid())::text);

DROP POLICY IF EXISTS "user_blocked_senders_owner" ON "user_blocked_senders";
CREATE POLICY "user_blocked_senders_owner" ON "user_blocked_senders"
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid())::text)
  WITH CHECK (user_id = (select auth.uid())::text);

DROP POLICY IF EXISTS "user_philatelist_ledger_owner" ON "user_philatelist_ledger";
CREATE POLICY "user_philatelist_ledger_owner" ON "user_philatelist_ledger"
  FOR SELECT TO authenticated USING (user_id = (select auth.uid())::text);

DROP POLICY IF EXISTS "contacts_owner" ON "contacts";
CREATE POLICY "contacts_owner" ON "contacts"
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid())::text)
  WITH CHECK (user_id = (select auth.uid())::text);

DROP POLICY IF EXISTS "notifications_owner" ON "notifications";
CREATE POLICY "notifications_owner" ON "notifications"
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid())::text)
  WITH CHECK (user_id = (select auth.uid())::text);

DROP POLICY IF EXISTS "push_subscriptions_owner" ON "push_subscriptions";
CREATE POLICY "push_subscriptions_owner" ON "push_subscriptions"
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid())::text)
  WITH CHECK (user_id = (select auth.uid())::text);
