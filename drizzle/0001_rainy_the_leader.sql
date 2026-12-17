ALTER TABLE "letters" ALTER COLUMN "salutation" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "letters" ALTER COLUMN "body_text" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "letters" ALTER COLUMN "word_count" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "letters" ALTER COLUMN "closing" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "public_key_jwk" jsonb;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "encrypted_private_key" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "private_key_salt" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "private_key_iv" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "key_version" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "letters" ADD COLUMN "encryption_version" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "letters" ADD COLUMN "encrypted_payload" text;--> statement-breakpoint
ALTER TABLE "letters" ADD COLUMN "payload_iv" text;--> statement-breakpoint
ALTER TABLE "letters" ADD COLUMN "recipient_wrapped_key" text;--> statement-breakpoint
ALTER TABLE "letters" ADD COLUMN "sender_wrapped_key" text;