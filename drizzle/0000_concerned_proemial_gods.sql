CREATE TABLE "cities" (
	"city_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"country_code" char(2) NOT NULL,
	"region_name" text NOT NULL,
	"name" text NOT NULL,
	"historical_alias" text,
	"primary_post_code" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"is_major_hub" boolean DEFAULT false NOT NULL,
	"lod_tier" smallint DEFAULT 4 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cities_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "countries" (
	"country_code" char(2) PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"historical_name" text,
	"currency_label" text DEFAULT 'Pence' NOT NULL,
	"landmass_group" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gpo_offices" (
	"gpo_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"city_id" uuid NOT NULL,
	"gpo_code" text NOT NULL,
	"office_name" text NOT NULL,
	"postal_code" text NOT NULL,
	"office_tier" text DEFAULT 'DISTRICT_PO' NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"parent_hub_gpo_id" uuid,
	"supports_steamer" boolean DEFAULT false NOT NULL,
	"supports_railway" boolean DEFAULT true NOT NULL,
	"daily_capacity" integer DEFAULT 100000 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gpo_offices_gpo_code_unique" UNIQUE("gpo_code")
);
--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"po_box_code" text NOT NULL,
	"handle" text,
	"email_lookup_hash" text NOT NULL,
	"monogram" text DEFAULT 'E. R.' NOT NULL,
	"home_gpo_id" uuid,
	"home_city_slug" text DEFAULT 'dhaka' NOT NULL,
	"default_paper" text DEFAULT 'stock-cream' NOT NULL,
	"default_frame" text DEFAULT 'frame-classic' NOT NULL,
	"default_ink" text DEFAULT 'ink-sepia' NOT NULL,
	"default_font" text DEFAULT 'font-literary' NOT NULL,
	"allow_anonymous_mail" boolean DEFAULT true NOT NULL,
	"anon_daily_cap" smallint DEFAULT 15 NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"version" bigint DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_po_box_code_unique" UNIQUE("po_box_code"),
	CONSTRAINT "users_handle_unique" UNIQUE("handle"),
	CONSTRAINT "users_email_lookup_hash_unique" UNIQUE("email_lookup_hash")
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "contacts" (
	"contact_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"city_slug" text NOT NULL,
	"po_box_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "letter_route_legs" (
	"leg_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"letter_id" uuid NOT NULL,
	"leg_sequence" smallint NOT NULL,
	"from_gpo_id" uuid NOT NULL,
	"to_gpo_id" uuid NOT NULL,
	"carrier_mode" text NOT NULL,
	"depart_at" timestamp with time zone NOT NULL,
	"arrive_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "letters" (
	"letter_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"client_dispatch_id" uuid NOT NULL,
	"sender_type" text DEFAULT 'USER' NOT NULL,
	"sender_user_id" text,
	"sender_display_name" text NOT NULL,
	"sender_city_slug" text NOT NULL,
	"sender_anon_fp_hash" text,
	"anon_reply_token_hash" text,
	"recipient_user_id" text,
	"recipient_po_box_code" text,
	"recipient_email_hash" text,
	"recipient_display_name" text NOT NULL,
	"recipient_city_slug" text NOT NULL,
	"origin_gpo_id" uuid,
	"destination_gpo_id" uuid,
	"distance_km" integer NOT NULL,
	"leagues" integer NOT NULL,
	"carrier_mode" text NOT NULL,
	"total_hours" integer NOT NULL,
	"postage_tariff" text NOT NULL,
	"arrives_at" timestamp with time zone NOT NULL,
	"salutation" text NOT NULL,
	"body_text" text NOT NULL,
	"word_count" smallint NOT NULL,
	"closing" text NOT NULL,
	"stationery_spec" jsonb NOT NULL,
	"reply_to_letter_id" uuid,
	"delivery_state" text DEFAULT 'IN_TRANSIT' NOT NULL,
	"collected_at" timestamp with time zone,
	"opened_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"notification_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"letter_id" uuid,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outbox_events" (
	"event_id" bigserial PRIMARY KEY NOT NULL,
	"aggregate_type" text NOT NULL,
	"aggregate_id" text NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user_blocked_senders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"blocked_user_id" text,
	"blocked_anon_fp_hash" text,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_mailbox_counters" (
	"user_id" text PRIMARY KEY NOT NULL,
	"in_transit_count" integer DEFAULT 0 NOT NULL,
	"uncollected_count" integer DEFAULT 0 NOT NULL,
	"unread_inbox_count" integer DEFAULT 0 NOT NULL,
	"keepsake_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_philatelist_ledger" (
	"user_id" text NOT NULL,
	"item_type" text NOT NULL,
	"item_code" text NOT NULL,
	"first_collected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"collect_count" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "user_philatelist_ledger_user_id_item_type_item_code_pk" PRIMARY KEY("user_id","item_type","item_code")
);
--> statement-breakpoint
ALTER TABLE "cities" ADD CONSTRAINT "cities_country_code_countries_country_code_fk" FOREIGN KEY ("country_code") REFERENCES "public"."countries"("country_code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gpo_offices" ADD CONSTRAINT "gpo_offices_city_id_cities_city_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."cities"("city_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_home_gpo_id_gpo_offices_gpo_id_fk" FOREIGN KEY ("home_gpo_id") REFERENCES "public"."gpo_offices"("gpo_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letter_route_legs" ADD CONSTRAINT "letter_route_legs_letter_id_letters_letter_id_fk" FOREIGN KEY ("letter_id") REFERENCES "public"."letters"("letter_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letter_route_legs" ADD CONSTRAINT "letter_route_legs_from_gpo_id_gpo_offices_gpo_id_fk" FOREIGN KEY ("from_gpo_id") REFERENCES "public"."gpo_offices"("gpo_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letter_route_legs" ADD CONSTRAINT "letter_route_legs_to_gpo_id_gpo_offices_gpo_id_fk" FOREIGN KEY ("to_gpo_id") REFERENCES "public"."gpo_offices"("gpo_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letters" ADD CONSTRAINT "letters_sender_user_id_users_id_fk" FOREIGN KEY ("sender_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letters" ADD CONSTRAINT "letters_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letters" ADD CONSTRAINT "letters_origin_gpo_id_gpo_offices_gpo_id_fk" FOREIGN KEY ("origin_gpo_id") REFERENCES "public"."gpo_offices"("gpo_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letters" ADD CONSTRAINT "letters_destination_gpo_id_gpo_offices_gpo_id_fk" FOREIGN KEY ("destination_gpo_id") REFERENCES "public"."gpo_offices"("gpo_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_letter_id_letters_letter_id_fk" FOREIGN KEY ("letter_id") REFERENCES "public"."letters"("letter_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_blocked_senders" ADD CONSTRAINT "user_blocked_senders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_blocked_senders" ADD CONSTRAINT "user_blocked_senders_blocked_user_id_users_id_fk" FOREIGN KEY ("blocked_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_mailbox_counters" ADD CONSTRAINT "user_mailbox_counters_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_philatelist_ledger" ADD CONSTRAINT "user_philatelist_ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_cities_country_region" ON "cities" USING btree ("country_code","region_name");--> statement-breakpoint
CREATE INDEX "idx_gpo_city_postal" ON "gpo_offices" USING btree ("city_id","postal_code");--> statement-breakpoint
CREATE INDEX "idx_contacts_user" ON "contacts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_letter_leg_seq" ON "letter_route_legs" USING btree ("letter_id","leg_sequence");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_letters_client_dispatch_id" ON "letters" USING btree ("client_dispatch_id");--> statement-breakpoint
CREATE INDEX "idx_letters_recipient_state_arrives" ON "letters" USING btree ("recipient_user_id","delivery_state","arrives_at");--> statement-breakpoint
CREATE INDEX "idx_letters_sweeper" ON "letters" USING btree ("delivery_state","arrives_at");--> statement-breakpoint
CREATE INDEX "idx_letters_unclaimed_email" ON "letters" USING btree ("recipient_email_hash","delivery_state");--> statement-breakpoint
CREATE INDEX "idx_notif_user_unread" ON "notifications" USING btree ("user_id","is_read","created_at");--> statement-breakpoint
CREATE INDEX "idx_outbox_unprocessed" ON "outbox_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_blocked_user_lookup" ON "user_blocked_senders" USING btree ("user_id","blocked_user_id","blocked_anon_fp_hash");