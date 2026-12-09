import {
  boolean,
  char,
  doublePrecision,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const countries = pgTable('countries', {
  countryCode: char('country_code', { length: 2 }).primaryKey(),
  name: text('name').notNull(),
  historicalName: text('historical_name'),
  currencyLabel: text('currency_label').notNull().default('Pence'),
  landmassGroup: text('landmass_group').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cities = pgTable(
  'cities',
  {
    cityId: uuid('city_id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    countryCode: char('country_code', { length: 2 })
      .notNull()
      .references(() => countries.countryCode),
    regionName: text('region_name').notNull(),
    name: text('name').notNull(),
    historicalAlias: text('historical_alias'),
    primaryPostCode: text('primary_post_code').notNull(),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    isMajorHub: boolean('is_major_hub').notNull().default(false),
    lodTier: smallint('lod_tier').notNull().default(4),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_cities_country_region').on(t.countryCode, t.regionName)]
);

export const gpoOffices = pgTable(
  'gpo_offices',
  {
    gpoId: uuid('gpo_id').primaryKey().defaultRandom(),
    cityId: uuid('city_id')
      .notNull()
      .references(() => cities.cityId),
    gpoCode: text('gpo_code').notNull().unique(),
    officeName: text('office_name').notNull(),
    postalCode: text('postal_code').notNull(),
    officeTier: text('office_tier').notNull().default('DISTRICT_PO'),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    parentHubGpoId: uuid('parent_hub_gpo_id'),
    supportsSteamer: boolean('supports_steamer').notNull().default(false),
    supportsRailway: boolean('supports_railway').notNull().default(true),
    dailyCapacity: integer('daily_capacity').notNull().default(100000),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_gpo_city_postal').on(t.cityId, t.postalCode)]
);
