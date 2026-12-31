import { sql } from 'drizzle-orm';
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

export const guestDesks = pgTable('guest_desks', {
  deskId: uuid('desk_id').primaryKey().defaultRandom(),
  tokenHash: text('token_hash').notNull().unique(),
  claimedByUserId: text('claimed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
});

export const letters = pgTable(
  'letters',
  {
    letterId: uuid('letter_id').primaryKey().defaultRandom(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
    clientDispatchId: uuid('client_dispatch_id').notNull(),

    senderType: text('sender_type').$type<'USER' | 'ANONYMOUS'>().notNull().default('USER'),
    isAnonymous: boolean('is_anonymous').notNull().default(false),
    senderUserId: text('sender_user_id').references(() => users.id, { onDelete: 'set null' }),
    senderGuestDeskId: uuid('sender_guest_desk_id').references(() => guestDesks.deskId, {
      onDelete: 'set null',
    }),
    senderPostalAddress: text('sender_postal_address'),
    senderGuestSessionHash: text('sender_guest_session_hash'),
    senderDisplayName: text('sender_display_name').notNull(),
    senderCitySlug: text('sender_city_slug').notNull(),
    senderAnonFpHash: text('sender_anon_fp_hash'),
    anonReplyTokenHash: text('anon_reply_token_hash'),

    recipientUserId: text('recipient_user_id').references(() => users.id, { onDelete: 'set null' }),
    recipientGuestDeskId: uuid('recipient_guest_desk_id').references(() => guestDesks.deskId, {
      onDelete: 'set null',
    }),
    hideDestination: boolean('hide_destination').notNull().default(false),
    recipientPoBoxCode: text('recipient_po_box_code'),
    recipientPostalAddress: text('recipient_postal_address'),
    recipientEmailHash: text('recipient_email_hash'),
    recipientDisplayName: text('recipient_display_name').notNull(),
    recipientCitySlug: text('recipient_city_slug').notNull(),

    originGpoId: uuid('origin_gpo_id').references(() => gpoOffices.gpoId),
    destinationGpoId: uuid('destination_gpo_id').references(() => gpoOffices.gpoId),
    distanceKm: integer('distance_km').notNull(),
    leagues: integer('leagues').notNull(),
    carrierMode: text('carrier_mode').notNull(),
    totalHours: integer('total_hours').notNull(),
    postageTariff: text('postage_tariff').notNull(),
    arrivesAt: timestamp('arrives_at', { withTimezone: true }).notNull(),

    salutation: text('salutation'),
    bodyText: text('body_text'),
    wordCount: smallint('word_count').notNull().default(0),
    closing: text('closing'),

    encryptionVersion: smallint('encryption_version').$type<0 | 1>().notNull().default(0),
    encryptedPayload: text('encrypted_payload'),
    payloadIv: text('payload_iv'),
    recipientWrappedKey: text('recipient_wrapped_key'),
    senderWrappedKey: text('sender_wrapped_key'),

    stationerySpec: jsonb('stationery_spec').$type<StationerySpec>().notNull(),
    replyToLetterId: uuid('reply_to_letter_id'),

    deliveryState: text('delivery_state').notNull().default('IN_TRANSIT'),
    collectedAt: timestamp('collected_at', { withTimezone: true }),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    uniqueIndex('idx_letters_client_dispatch_id').on(t.clientDispatchId),
    index('idx_letters_recipient_state_arrives').on(t.recipientUserId, t.deliveryState, t.arrivesAt),
    index('idx_letters_recipient_sent')
      .on(t.recipientUserId, t.sentAt)
      .where(sql`${t.recipientUserId} IS NOT NULL AND ${t.deliveryState} <> 'RECALLED'`),
    index('idx_letters_recipient_inbox_arrives')
      .on(t.recipientUserId, t.arrivesAt)
      .where(
        sql`${t.recipientUserId} IS NOT NULL AND ${t.deliveryState} IN ('ARRIVED_AT_POSTBOX', 'COLLECTED', 'OPENED')`
      ),
    index('idx_letters_recipient_archived')
      .on(t.recipientUserId, t.archivedAt)
      .where(sql`${t.deliveryState} = 'ARCHIVED'`),
    index('idx_letters_recipient_quarantined')
      .on(t.recipientUserId, t.sentAt)
      .where(sql`${t.deliveryState} = 'QUARANTINED'`),
    index('idx_letters_sender_sent')
      .on(t.senderUserId, t.sentAt)
      .where(sql`${t.senderUserId} IS NOT NULL`),
    index('idx_letters_sweeper_queued')
      .on(t.sentAt)
      .where(sql`${t.deliveryState} = 'QUEUED'`),
    index('idx_letters_sweeper_in_transit')
      .on(t.arrivesAt)
      .where(sql`${t.deliveryState} = 'IN_TRANSIT'`),
    index('idx_letters_sweeper_pending_claim')
      .on(t.sentAt)
      .where(sql`${t.deliveryState} = 'PENDING_CLAIM'`),
    index('idx_letters_unclaimed_email')
      .on(t.recipientEmailHash)
      .where(
        sql`${t.recipientEmailHash} IS NOT NULL AND ${t.deliveryState} = 'PENDING_CLAIM' AND ${t.recipientUserId} IS NULL`
      ),
    index('idx_letters_recipient_postal_addr')
      .on(t.recipientPostalAddress)
      .where(sql`${t.recipientPostalAddress} IS NOT NULL AND ${t.recipientUserId} IS NULL`),
    index('idx_letters_sender_guest')
      .on(t.senderGuestSessionHash)
      .where(sql`${t.senderGuestSessionHash} IS NOT NULL`),
    index('idx_letters_anon_reply_token_hash')
      .on(t.anonReplyTokenHash)
      .where(sql`${t.anonReplyTokenHash} IS NOT NULL`),
    index('idx_letters_reply_to_letter_id')
      .on(t.replyToLetterId)
      .where(sql`${t.replyToLetterId} IS NOT NULL`),
    index('idx_letters_sender_guest_desk_sent')
      .on(t.senderGuestDeskId, t.sentAt)
      .where(sql`${t.senderGuestDeskId} IS NOT NULL`),
    index('idx_letters_recipient_guest_desk_sent')
      .on(t.recipientGuestDeskId, t.sentAt)
      .where(sql`${t.recipientGuestDeskId} IS NOT NULL`),
  ]
);

export const clientLetterSummaryColumns = {
  letterId: letters.letterId,
  sentAt: letters.sentAt,
  clientDispatchId: letters.clientDispatchId,
  senderType: letters.senderType,
  isAnonymous: letters.isAnonymous,
  senderUserId: letters.senderUserId,
  senderGuestDeskId: letters.senderGuestDeskId,
  senderPostalAddress: letters.senderPostalAddress,
  senderDisplayName: letters.senderDisplayName,
  senderCitySlug: letters.senderCitySlug,
  recipientUserId: letters.recipientUserId,
  recipientGuestDeskId: letters.recipientGuestDeskId,
  hideDestination: letters.hideDestination,
  recipientPoBoxCode: letters.recipientPoBoxCode,
  recipientPostalAddress: letters.recipientPostalAddress,
  recipientDisplayName: letters.recipientDisplayName,
  recipientCitySlug: letters.recipientCitySlug,
  originGpoId: letters.originGpoId,
  destinationGpoId: letters.destinationGpoId,
  distanceKm: letters.distanceKm,
  leagues: letters.leagues,
  carrierMode: letters.carrierMode,
  totalHours: letters.totalHours,
  postageTariff: letters.postageTariff,
  arrivesAt: letters.arrivesAt,
  wordCount: letters.wordCount,
  encryptionVersion: letters.encryptionVersion,
  stationerySpec: letters.stationerySpec,
  replyToLetterId: letters.replyToLetterId,
  deliveryState: letters.deliveryState,
  collectedAt: letters.collectedAt,
  openedAt: letters.openedAt,
  archivedAt: letters.archivedAt,
  version: letters.version,
};

export const clientLetterColumns = {
  ...clientLetterSummaryColumns,
  salutation: letters.salutation,
  bodyText: letters.bodyText,
  closing: letters.closing,
  encryptedPayload: letters.encryptedPayload,
  payloadIv: letters.payloadIv,
  recipientWrappedKey: letters.recipientWrappedKey,
  senderWrappedKey: letters.senderWrappedKey,
};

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
  sentCount: integer('sent_count').notNull().default(0),
  receivedCount: integer('received_count').notNull().default(0),
  unreadNotifCount: integer('unread_notif_count').notNull().default(0),
  totalDistanceKm: integer('total_distance_km').notNull().default(0),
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
  (t) => [
    uniqueIndex('idx_blocked_user_pair')
      .on(t.userId, t.blockedUserId)
      .where(sql`${t.blockedUserId} IS NOT NULL`),
    uniqueIndex('idx_blocked_anon_pair')
      .on(t.userId, t.blockedAnonFpHash)
      .where(sql`${t.blockedAnonFpHash} IS NOT NULL`),
    index('idx_blocked_sender_fk')
      .on(t.blockedUserId)
      .where(sql`${t.blockedUserId} IS NOT NULL`),
  ]
);

export const userPhilatelistLedger = pgTable(
  'user_philatelist_ledger',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    itemType: text('item_type').$type<'STAMP' | 'POSTMARK'>().notNull(),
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
    postalAddress: text('postal_address'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_contacts_user').on(t.userId),
    index('idx_contacts_user_po_box')
      .on(t.userId, t.poBoxCode)
      .where(sql`${t.poBoxCode} IS NOT NULL`),
    index('idx_contacts_user_postal_addr')
      .on(t.userId, t.postalAddress)
      .where(sql`${t.postalAddress} IS NOT NULL`),
  ]
);

export const contactRequests = pgTable(
  'contact_requests',
  {
    requestId: uuid('request_id').primaryKey().defaultRandom(),
    requesterUserId: text('requester_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetUserId: text('target_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    letterId: uuid('letter_id').references(() => letters.letterId, { onDelete: 'set null' }),
    status: text('status').notNull().default('PENDING'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('uq_contact_req_pending_pair')
      .on(t.requesterUserId, t.targetUserId)
      .where(sql`${t.status} = 'PENDING'`),
    index('idx_contact_req_target_status').on(t.targetUserId, t.status, t.createdAt),
    index('idx_contact_req_requester_status').on(t.requesterUserId, t.status, t.createdAt),
    index('idx_contact_req_requester_target_status').on(
      t.requesterUserId,
      t.targetUserId,
      t.status,
      t.respondedAt
    ),
  ]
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
  (t) => [
    index('idx_notif_user_created').on(t.userId, t.createdAt),
    index('idx_notif_user_unread')
      .on(t.userId, t.createdAt)
      .where(sql`${t.isRead} = false`),
    index('idx_notif_letter_id')
      .on(t.letterId)
      .where(sql`${t.letterId} IS NOT NULL`),
  ]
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
  (t) => [
    index('idx_outbox_unprocessed')
      .on(t.createdAt)
      .where(sql`${t.processedAt} IS NULL`),
  ]
);

export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_push_subscriptions_user').on(t.userId)]
);

export const postalPrompts = pgTable(
  'postal_prompts',
  {
    promptId: uuid('prompt_id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    lang: text('lang').notNull(),
    kind: text('kind').notNull(),
    mood: text('mood').notNull(),
    body: text('body').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_postal_prompts_lang_kind_active').on(t.lang, t.kind, t.isActive),
  ]
);

export const contentModerationTerms = pgTable(
  'content_moderation_terms',
  {
    termId: uuid('term_id').primaryKey().defaultRandom(),
    term: text('term').notNull(),
    normalizedTerm: text('normalized_term').notNull().unique(),
    category: text('category').notNull().default('SLANG'),
    matchMode: text('match_mode').notNull().default('WORD'),
    scope: text('scope').notNull().default('ALL'),
    severity: text('severity').notNull().default('BLOCK'),
    isActive: boolean('is_active').notNull().default(true),
    notes: text('notes'),
    createdByEmail: text('created_by_email'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_moderation_terms_active_scope').on(t.isActive, t.scope),
    index('idx_moderation_terms_category').on(t.category, t.isActive),
  ]
);

export const sharedLetterLinks = pgTable(
  'shared_letter_links',
  {
    linkId: uuid('link_id').primaryKey().defaultRandom(),
    letterId: uuid('letter_id')
      .notNull()
      .unique()
      .references(() => letters.letterId, { onDelete: 'cascade' }),
    senderUserId: text('sender_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull().unique(),
    recipientLabel: text('recipient_label'),
    accessMode: text('access_mode').notNull().default('SINGLE_RECIPIENT'),
    unlockAt: timestamp('unlock_at', { withTimezone: true }),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    openCount: integer('open_count').notNull().default(0),
    claimedTokenHash: text('claimed_token_hash'),
    frozenAt: timestamp('frozen_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_shared_links_sender_created').on(t.senderUserId, t.createdAt.desc()),
  ]
);

export const sharedLinkQuotaResets = pgTable(
  'shared_link_quota_resets',
  {
    resetId: uuid('reset_id').primaryKey().defaultRandom(),
    scope: text('scope').notNull(),
    targetUserId: text('target_user_id').references(() => users.id, { onDelete: 'cascade' }),
    resetByUserId: text('reset_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: text('reason'),
    resetAt: timestamp('reset_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_shared_link_quota_resets_scope_at').on(t.scope, t.resetAt.desc()),
    index('idx_shared_link_quota_resets_target_at').on(t.targetUserId, t.resetAt.desc()),
  ]
);

export const sharedLetterLinkOpens = pgTable(
  'shared_letter_link_opens',
  {
    openId: uuid('open_id').primaryKey().defaultRandom(),
    linkId: uuid('link_id')
      .notNull()
      .references(() => sharedLetterLinks.linkId, { onDelete: 'cascade' }),
    visitorHash: text('visitor_hash').notNull(),
    deviceType: text('device_type').notNull().default('unknown'),
    countryCode: text('country_code'),
    city: text('city'),
    isFirstOpen: boolean('is_first_open').notNull().default(false),
    openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_shared_link_opens_link_at').on(t.linkId, t.openedAt.desc()),
    index('idx_shared_link_opens_link_visitor').on(t.linkId, t.visitorHash, t.openedAt.desc()),
  ]
);
