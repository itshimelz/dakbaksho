import {
  bigint,
  boolean,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { gpoOffices } from './geo';

// Better Auth compatible core tables extended with 1886 Postal Identity
export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),

  // Unique 1886 Postal Identity
  poBoxCode: text('po_box_code').notNull().unique(), // e.g., 'BD-1000-8842A'
  handle: text('handle').unique(),
  emailLookupHash: text('email_lookup_hash').notNull().unique(), // HMAC-SHA256 hex for blind routing
  monogram: text('monogram').notNull().default('E. R.'),
  homeGpoId: uuid('home_gpo_id').references(() => gpoOffices.gpoId),
  homeCitySlug: text('home_city_slug').notNull().default('dhaka'),
  defaultPaper: text('default_paper').notNull().default('stock-cream'),
  defaultFrame: text('default_frame').notNull().default('frame-classic'),
  defaultInk: text('default_ink').notNull().default('ink-sepia'),
  defaultFont: text('default_font').notNull().default('font-literary'),
  allowAnonymousMail: boolean('allow_anonymous_mail').notNull().default(true),
  anonDailyCap: smallint('anon_daily_cap').notNull().default(15),
  status: text('status').notNull().default('ACTIVE'),
  version: bigint('version', { mode: 'number' }).notNull().default(1),

  // End-to-End Encryption (E2EE) identity keypair & passphrase-wrapped backup
  publicKeyJwk: jsonb('public_key_jwk').$type<JsonWebKey>(),
  encryptedPrivateKey: text('encrypted_private_key'),
  privateKeySalt: text('private_key_salt'),
  privateKeyIv: text('private_key_iv'),
  keyVersion: smallint('key_version').notNull().default(1),

  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable('sessions', {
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
});

export const accounts = pgTable('accounts', {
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
});

export const verifications = pgTable('verifications', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});
