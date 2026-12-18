DROP INDEX "idx_letters_sweeper";--> statement-breakpoint
DROP INDEX "idx_blocked_user_lookup";--> statement-breakpoint
DROP INDEX "idx_postal_handles_owner";--> statement-breakpoint
DROP INDEX "idx_postal_handles_guest";--> statement-breakpoint
DROP INDEX "idx_postal_handles_kind_expires";--> statement-breakpoint
DROP INDEX "idx_letters_unclaimed_email";--> statement-breakpoint
DROP INDEX "idx_letters_recipient_postal_addr";--> statement-breakpoint
DROP INDEX "idx_letters_sender_guest";--> statement-breakpoint
DROP INDEX "idx_notif_user_unread";--> statement-breakpoint
DROP INDEX "idx_outbox_unprocessed";--> statement-breakpoint
CREATE INDEX "idx_accounts_user_id" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_accounts_provider_account" ON "accounts" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_user_id" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_expires_at" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_verifications_identifier" ON "verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "idx_contacts_user_po_box" ON "contacts" USING btree ("user_id","po_box_code") WHERE "contacts"."po_box_code" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_contacts_user_postal_addr" ON "contacts" USING btree ("user_id","postal_address") WHERE "contacts"."postal_address" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_letters_recipient_archived" ON "letters" USING btree ("recipient_user_id","archived_at") WHERE "letters"."delivery_state" = 'ARCHIVED';--> statement-breakpoint
CREATE INDEX "idx_letters_recipient_quarantined" ON "letters" USING btree ("recipient_user_id","sent_at") WHERE "letters"."delivery_state" = 'QUARANTINED';--> statement-breakpoint
CREATE INDEX "idx_letters_sender_sent" ON "letters" USING btree ("sender_user_id","sent_at") WHERE "letters"."sender_user_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_letters_sweeper_queued" ON "letters" USING btree ("sent_at") WHERE "letters"."delivery_state" = 'QUEUED';--> statement-breakpoint
CREATE INDEX "idx_letters_sweeper_in_transit" ON "letters" USING btree ("arrives_at") WHERE "letters"."delivery_state" = 'IN_TRANSIT';--> statement-breakpoint
CREATE INDEX "idx_letters_sweeper_pending_claim" ON "letters" USING btree ("sent_at") WHERE "letters"."delivery_state" = 'PENDING_CLAIM';--> statement-breakpoint
CREATE INDEX "idx_notif_letter_id" ON "notifications" USING btree ("letter_id") WHERE "notifications"."letter_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_blocked_user_pair" ON "user_blocked_senders" USING btree ("user_id","blocked_user_id") WHERE "user_blocked_senders"."blocked_user_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "idx_blocked_anon_pair" ON "user_blocked_senders" USING btree ("user_id","blocked_anon_fp_hash") WHERE "user_blocked_senders"."blocked_anon_fp_hash" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_blocked_sender_fk" ON "user_blocked_senders" USING btree ("blocked_user_id") WHERE "user_blocked_senders"."blocked_user_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_postal_handles_owner" ON "postal_handles" USING btree ("owner_user_id") WHERE "postal_handles"."owner_user_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_postal_handles_guest" ON "postal_handles" USING btree ("guest_session_hash") WHERE "postal_handles"."guest_session_hash" IS NOT NULL AND "postal_handles"."kind" = 'PROVISIONAL';--> statement-breakpoint
CREATE INDEX "idx_postal_handles_kind_expires" ON "postal_handles" USING btree ("kind","expires_at") WHERE "postal_handles"."expires_at" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_letters_unclaimed_email" ON "letters" USING btree ("recipient_email_hash") WHERE "letters"."recipient_email_hash" IS NOT NULL AND "letters"."delivery_state" = 'PENDING_CLAIM' AND "letters"."recipient_user_id" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_letters_recipient_postal_addr" ON "letters" USING btree ("recipient_postal_address") WHERE "letters"."recipient_postal_address" IS NOT NULL AND "letters"."recipient_user_id" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_letters_sender_guest" ON "letters" USING btree ("sender_guest_session_hash") WHERE "letters"."sender_guest_session_hash" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_notif_user_unread" ON "notifications" USING btree ("user_id","created_at") WHERE "notifications"."is_read" = false;--> statement-breakpoint
CREATE INDEX "idx_outbox_unprocessed" ON "outbox_events" USING btree ("created_at") WHERE "outbox_events"."processed_at" IS NULL;