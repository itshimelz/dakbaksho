CREATE INDEX IF NOT EXISTS "idx_letters_recipient_sent"
  ON "letters" USING btree ("recipient_user_id", "sent_at" DESC)
  WHERE "recipient_user_id" IS NOT NULL AND "delivery_state" <> 'RECALLED';

CREATE INDEX IF NOT EXISTS "idx_letters_recipient_inbox_arrives"
  ON "letters" USING btree ("recipient_user_id", "arrives_at" DESC)
  WHERE "recipient_user_id" IS NOT NULL
    AND "delivery_state" IN ('ARRIVED_AT_POSTBOX', 'COLLECTED', 'OPENED');

CREATE INDEX IF NOT EXISTS "idx_notif_user_created"
  ON "notifications" USING btree ("user_id", "created_at" DESC);

ALTER TABLE "user_mailbox_counters"
  ADD COLUMN IF NOT EXISTS "sent_count" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "received_count" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "unread_notif_count" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "total_distance_km" integer NOT NULL DEFAULT 0;

INSERT INTO "user_mailbox_counters" (
  "user_id",
  "in_transit_count",
  "uncollected_count",
  "unread_inbox_count",
  "keepsake_count",
  "sent_count",
  "received_count",
  "unread_notif_count",
  "total_distance_km",
  "updated_at"
)
SELECT
  u."id",
  COALESCE(rec."in_transit_count", 0),
  COALESCE(rec."uncollected_count", 0),
  COALESCE(rec."unread_inbox_count", 0),
  COALESCE(rec."keepsake_count", 0),
  COALESCE(snt."sent_count", 0),
  COALESCE(rec."received_count", 0),
  COALESCE(ntf."unread_notif_count", 0),
  COALESCE(snt."sent_km", 0) + COALESCE(rec."received_km", 0),
  NOW()
FROM "users" u
LEFT JOIN (
  SELECT
    "recipient_user_id" AS "uid",
    COUNT(*) FILTER (WHERE "delivery_state" IN ('QUEUED', 'IN_TRANSIT'))::int AS "in_transit_count",
    COUNT(*) FILTER (WHERE "delivery_state" = 'ARRIVED_AT_POSTBOX')::int AS "uncollected_count",
    COUNT(*) FILTER (WHERE "delivery_state" = 'COLLECTED')::int AS "unread_inbox_count",
    COUNT(*) FILTER (WHERE "delivery_state" = 'ARCHIVED')::int AS "keepsake_count",
    COUNT(*) FILTER (WHERE "delivery_state" IN ('ARRIVED_AT_POSTBOX', 'COLLECTED', 'OPENED', 'ARCHIVED'))::int AS "received_count",
    COALESCE(SUM("distance_km") FILTER (WHERE "delivery_state" IN ('ARRIVED_AT_POSTBOX', 'COLLECTED', 'OPENED', 'ARCHIVED')), 0)::int AS "received_km"
  FROM "letters"
  WHERE "recipient_user_id" IS NOT NULL
  GROUP BY "recipient_user_id"
) rec ON rec."uid" = u."id"
LEFT JOIN (
  SELECT
    "sender_user_id" AS "uid",
    COUNT(*) FILTER (WHERE "delivery_state" NOT IN ('RECALLED', 'SHARED_LINK'))::int AS "sent_count",
    COALESCE(SUM("distance_km") FILTER (WHERE "delivery_state" NOT IN ('RECALLED', 'SHARED_LINK')), 0)::int AS "sent_km"
  FROM "letters"
  WHERE "sender_user_id" IS NOT NULL
  GROUP BY "sender_user_id"
) snt ON snt."uid" = u."id"
LEFT JOIN (
  SELECT
    "user_id" AS "uid",
    COUNT(*) FILTER (WHERE "is_read" = false)::int AS "unread_notif_count"
  FROM "notifications"
  GROUP BY "user_id"
) ntf ON ntf."uid" = u."id"
ON CONFLICT ("user_id") DO UPDATE SET
  "in_transit_count" = EXCLUDED."in_transit_count",
  "uncollected_count" = EXCLUDED."uncollected_count",
  "unread_inbox_count" = EXCLUDED."unread_inbox_count",
  "keepsake_count" = EXCLUDED."keepsake_count",
  "sent_count" = EXCLUDED."sent_count",
  "received_count" = EXCLUDED."received_count",
  "unread_notif_count" = EXCLUDED."unread_notif_count",
  "total_distance_km" = EXCLUDED."total_distance_km",
  "updated_at" = NOW();
