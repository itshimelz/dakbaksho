import {
  bigserial,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  boolean,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { gpoOffices } from './geo';
import type { StationerySpec } from '@/types/postal';

export const letters = pgTable(
  'letters',
  {
    letterId: uuid('letter_id').primaryKey().defaultRandom(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
    clientDispatchId: uuid('client_dispatch_id').notNull(),

    // Authenticated or Anonymous sender
    senderType: text('sender_type').notNull().default('USER'), // 'USER' | 'ANONYMOUS'
    senderUserId: text('sender_user_id').references(() => users.id, { onDelete: 'set null' }),
    senderDisplayName: text('sender_display_name').notNull(),
    senderCitySlug: text('sender_city_slug').notNull(),
    senderAnonFpHash: text('sender_anon_fp_hash'),
    anonReplyTokenHash: text('anon_reply_token_hash'),

    // Recipient addressing by userId, poBoxCode, or blind email hash
    recipientUserId: text('recipient_user_id').references(() => users.id, { onDelete: 'set null' }),
    recipientPoBoxCode: text('recipient_po_box_code'),
    recipientEmailHash: text('recipient_email_hash'),
    recipientDisplayName: text('recipient_display_name').notNull(),
    recipientCitySlug: text('recipient_city_slug').notNull(),

    // Multi-GPO routing & transit
    originGpoId: uuid('origin_gpo_id').references(() => gpoOffices.gpoId),
    destinationGpoId: uuid('destination_gpo_id').references(() => gpoOffices.gpoId),
    distanceKm: integer('distance_km').notNull(),
    leagues: integer('leagues').notNull(),
    carrierMode: text('carrier_mode').notNull(),
    totalHours: integer('total_hours').notNull(),
    postageTariff: text('postage_tariff').notNull(),
    arrivesAt: timestamp('arrives_at', { withTimezone: true }).notNull(),

    // Immutable content & exact sender stationery snapshot
    // Plaintext columns remain nullable for E2EE letters (encryptionVersion = 1)
    salutation: text('salutation'),
    bodyText: text('body_text'),
    wordCount: smallint('word_count').notNull().default(0),
    closing: text('closing'),

    // End-to-End Encryption (E2EE) envelope: 0 = legacy plaintext, 1 = AES-256-GCM + RSA-OAEP
    encryptionVersion: smallint('encryption_version').notNull().default(0),
    encryptedPayload: text('encrypted_payload'),
    payloadIv: text('payload_iv'),
    recipientWrappedKey: text('recipient_wrapped_key'),
    senderWrappedKey: text('sender_wrapped_key'),

    stationerySpec: jsonb('stationery_spec').$type<StationerySpec>().notNull(),
    replyToLetterId: uuid('reply_to_letter_id'),

    // State machine + optimistic concurrency lock
    deliveryState: text('delivery_state').notNull().default('IN_TRANSIT'),
    collectedAt: timestamp('collected_at', { withTimezone: true }),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    uniqueIndex('idx_letters_client_dispatch_id').on(t.clientDispatchId),
    index('idx_letters_recipient_state_arrives').on(t.recipientUserId, t.deliveryState, t.arrivesAt),
    index('idx_letters_sweeper').on(t.deliveryState, t.arrivesAt),
    index('idx_letters_unclaimed_email').on(t.recipientEmailHash, t.deliveryState),
  ]
);

export const letterRouteLegs = pgTable(
  'letter_route_legs',
  {
    legId: uuid('leg_id').primaryKey().defaultRandom(),
    letterId: uuid('letter_id')
      .notNull()
      .references(() => letters.letterId, { onDelete: 'cascade' }),
    legSequence: smallint('leg_sequence').notNull(),
    fromGpoId: uuid('from_gpo_id')
      .notNull()
      .references(() => gpoOffices.gpoId),
    toGpoId: uuid('to_gpo_id')
      .notNull()
      .references(() => gpoOffices.gpoId),
    carrierMode: text('carrier_mode').notNull(),
    departAt: timestamp('depart_at', { withTimezone: true }).notNull(),
    arriveAt: timestamp('arrive_at', { withTimezone: true }).notNull(),
    status: text('status').notNull().default('PENDING'),
  },
  (t) => [uniqueIndex('idx_letter_leg_seq').on(t.letterId, t.legSequence)]
);

export const userMailboxCounters = pgTable('user_mailbox_counters', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  inTransitCount: integer('in_transit_count').notNull().default(0),
  uncollectedCount: integer('uncollected_count').notNull().default(0),
  unreadInboxCount: integer('unread_inbox_count').notNull().default(0),
  keepsakeCount: integer('keepsake_count').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userBlockedSenders = pgTable(
  'user_blocked_senders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedUserId: text('blocked_user_id').references(() => users.id, { onDelete: 'cascade' }),
    blockedAnonFpHash: text('blocked_anon_fp_hash'),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_blocked_user_lookup').on(t.userId, t.blockedUserId, t.blockedAnonFpHash)]
);

export const userPhilatelistLedger = pgTable(
  'user_philatelist_ledger',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    itemType: text('item_type').notNull(), // 'STAMP' | 'POSTMARK'
    itemCode: text('item_code').notNull(),
    firstCollectedAt: timestamp('first_collected_at', { withTimezone: true }).notNull().defaultNow(),
    collectCount: integer('collect_count').notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.userId, t.itemType, t.itemCode] })]
);

export const contacts = pgTable(
  'contacts',
  {
    contactId: uuid('contact_id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    citySlug: text('city_slug').notNull(),
    poBoxCode: text('po_box_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_contacts_user').on(t.userId)]
);

export const notifications = pgTable(
  'notifications',
  {
    notificationId: uuid('notification_id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    letterId: uuid('letter_id').references(() => letters.letterId, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    message: text('message').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_notif_user_unread').on(t.userId, t.isRead, t.createdAt)]
);

export const outboxEvents = pgTable(
  'outbox_events',
  {
    eventId: bigserial('event_id', { mode: 'number' }).primaryKey(),
    aggregateType: text('aggregate_type').notNull(),
    aggregateId: text('aggregate_id').notNull(),
    eventType: text('event_type').notNull(),
    payload: jsonb('payload').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (t) => [index('idx_outbox_unprocessed').on(t.createdAt)]
);
