import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { gpoOffices } from './geo';
import type { NameVisibility, ReceivingPolicy } from '@/types/postal';

export type PostalHandleKind = 'PROVISIONAL' | 'ACTIVE' | 'RESERVED' | 'BANNED';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),

  poBoxCode: text('po_box_code').notNull().unique(),
  handle: text('handle').unique(),
  handleCanonical: text('handle_canonical').unique(),
  emailLookupHash: text('email_lookup_hash').notNull().unique(),
  monogram: text('monogram').notNull().default('E. R.'),
  homeGpoId: uuid('home_gpo_id').references(() => gpoOffices.gpoId),
  homeCitySlug: text('home_city_slug').notNull().default('dhaka'),
  defaultPaper: text('default_paper').notNull().default('stock-cream'),
  defaultFrame: text('default_frame').notNull().default('frame-classic'),
  defaultInk: text('default_ink').notNull().default('ink-sepia'),
  defaultFont: text('default_font').notNull().default('font-literary'),
  receivingPolicy: text('receiving_policy')
    .$type<ReceivingPolicy>()
    .notNull()
    .default('EVERYONE'),
  allowAnonymousMail: boolean('allow_anonymous_mail').notNull().default(true),
  hideHandle: boolean('hide_handle').notNull().default(false),
  nameVisibility: text('name_visibility')
    .$type<NameVisibility>()
    .notNull()
    .default('ONLY_ME'),
  anonDailyCap: smallint('anon_daily_cap').notNull().default(1000),
  status: text('status').notNull().default('ACTIVE'),
  version: bigint('version', { mode: 'number' }).notNull().default(1),

  e2eeEnabled: boolean('e2ee_enabled').notNull().default(false),
  publicKeyJwk: jsonb('public_key_jwk').$type<JsonWebKey>(),
  encryptedPrivateKey: text('encrypted_private_key'),
  privateKeySalt: text('private_key_salt'),
  privateKeyIv: text('private_key_iv'),
  keyVersion: smallint('key_version').notNull().default(1),
  keyHistory: jsonb('key_history')
    .$type<Array<{
      encryptedPrivateKey: string;
      privateKeySalt: string;
      privateKeyIv: string;
      keyVersion: number;
    }>>()
    .notNull()
    .default(sql`'[]'::jsonb`),

  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const postalHandles = pgTable(
  'postal_handles',
  {
    handleCanonical: text('handle_canonical').primaryKey(),
    handle: text('handle').notNull().unique(),
    kind: text('kind').$type<PostalHandleKind>().notNull(),
    ownerUserId: text('owner_user_id').references(() => users.id, { onDelete: 'set null' }),
    guestSessionHash: text('guest_session_hash'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_postal_handles_owner')
      .on(t.ownerUserId)
      .where(sql`${t.ownerUserId} IS NOT NULL`),
    index('idx_postal_handles_guest')
      .on(t.guestSessionHash)
      .where(sql`${t.guestSessionHash} IS NOT NULL AND ${t.kind} = 'PROVISIONAL'`),
    index('idx_postal_handles_kind_expires')
      .on(t.kind, t.expiresAt)
      .where(sql`${t.expiresAt} IS NOT NULL`),
  ]
);

export const userPoBoxAliases = pgTable(
  'user_po_box_aliases',
  {
    aliasId: uuid('alias_id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    poBoxCode: text('po_box_code').notNull().unique(),
    retiredAt: timestamp('retired_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_user_po_box_aliases_user').on(t.userId)]
);

export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [
    index('idx_sessions_user_id').on(t.userId),
    index('idx_sessions_expires_at').on(t.expiresAt),
  ]
);

export const accounts = pgTable(
  'accounts',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_accounts_user_id').on(t.userId),
    index('idx_accounts_provider_account').on(t.providerId, t.accountId),
  ]
);

export const verifications = pgTable(
  'verifications',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (t) => [index('idx_verifications_identifier').on(t.identifier)]
);

export const adminAuditLogs = pgTable(
  'admin_audit_logs',
  {
    auditId: uuid('audit_id').primaryKey().defaultRandom(),
    actorUserId: text('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id'),
    summary: text('summary').notNull(),
    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_admin_audit_logs_created_at').on(t.createdAt),
    index('idx_admin_audit_logs_actor_email').on(t.actorEmail, t.createdAt),
    index('idx_admin_audit_logs_target').on(t.targetType, t.targetId),
  ]
);

export const emailControlSettings = pgTable('email_control_settings', {
  id: text('id').primaryKey().default('default'),
  emailSendingEnabled: boolean('email_sending_enabled').notNull().default(true),
  verificationEnabled: boolean('verification_enabled').notNull().default(true),
  passwordResetEnabled: boolean('password_reset_enabled').notNull().default(true),
  welcomeEnabled: boolean('welcome_enabled').notNull().default(true),
  requireVerifiedEmail: boolean('require_verified_email').notNull().default(false),
  dailySendCap: integer('daily_send_cap').notNull().default(85),
  cooldownSeconds: integer('cooldown_seconds').notNull().default(60),
  hourlyPerEmailCap: integer('hourly_per_email_cap').notNull().default(3),
  hourlyPerIpCap: integer('hourly_per_ip_cap').notNull().default(5),
  blockedDomains: text('blocked_domains')
    .array()
    .notNull()
    .default(sql`ARRAY[]::text[]`),
  updatedByUserId: text('updated_by_user_id'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const emailDeliveryLogs = pgTable(
  'email_delivery_logs',
  {
    logId: uuid('log_id').primaryKey().defaultRandom(),
    purpose: text('purpose').notNull(),
    status: text('status').notNull(),
    recipientMasked: text('recipient_masked').notNull(),
    recipientHash: text('recipient_hash').notNull(),
    ipHash: text('ip_hash'),
    reason: text('reason'),
    resendId: text('resend_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_email_delivery_logs_created_at').on(t.createdAt.desc()),
    index('idx_email_delivery_logs_purpose_status_created').on(
      t.purpose,
      t.status,
      t.createdAt.desc()
    ),
  ]
);
