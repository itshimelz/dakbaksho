import { stat } from 'node:fs/promises';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { countries, gpoOffices } from '@/db/schema';
import { STAMPS } from '@/lib/stamps/registry';
import type {
  AdminAtlasSnapshot,
  AdminCityItem,
  AdminCountryItem,
  AdminGpoItem,
  AdminStampItem,
} from './atlas-types';

async function checkStampAssetPresence(src: string): Promise<boolean | null> {
  try {
    const cleanRel = src.replace(/^\/+/, '');
    const absPath = path.join(process.cwd(), 'public', cleanRel);
    const info = await stat(absPath);
    return info.isFile();
  } catch {
    return null;
  }
}

export async function getAdminAtlasSnapshot(): Promise<AdminAtlasSnapshot> {
  const checkedAt = new Date().toISOString();

  return withDbSession(async () => {
    const [countryRes, cityRes, gpoRes, stampLedgerRes, assetChecks] = await Promise.all([
      db.execute<{
        country_code: string;
        name: string;
        historical_name: string | null;
        currency_label: string;
        landmass_group: string;
        is_active: boolean;
        city_count: number;
        gpo_count: number;
      }>(sql`
        SELECT
          co.country_code,
          co.name,
          co.historical_name,
          co.currency_label,
          co.landmass_group,
          co.is_active,
          COALESCE((
            SELECT COUNT(*)::int FROM cities ci WHERE ci.country_code = co.country_code
          ), 0)::int AS city_count,
          COALESCE((
            SELECT COUNT(*)::int
            FROM gpo_offices g
            JOIN cities ci ON ci.city_id = g.city_id
            WHERE ci.country_code = co.country_code
          ), 0)::int AS gpo_count
        FROM countries co
        ORDER BY co.name ASC
      `),
      db.execute<{
        city_id: string;
        slug: string;
        country_code: string;
        region_name: string;
        name: string;
        historical_alias: string | null;
        primary_post_code: string;
        is_major_hub: boolean;
        lod_tier: number;
        gpo_count: number;
        active_gpo_count: number;
        user_count: number;
        sent_letter_count: number;
      }>(sql`
        SELECT
          ci.city_id,
          ci.slug,
          ci.country_code,
          ci.region_name,
          ci.name,
          ci.historical_alias,
          ci.primary_post_code,
          ci.is_major_hub,
          ci.lod_tier,
          COALESCE((
            SELECT COUNT(*)::int FROM gpo_offices g WHERE g.city_id = ci.city_id
          ), 0)::int AS gpo_count,
          COALESCE((
            SELECT COUNT(*)::int FROM gpo_offices g WHERE g.city_id = ci.city_id AND g.is_active = TRUE
          ), 0)::int AS active_gpo_count,
          COALESCE((
            SELECT COUNT(*)::int FROM users u WHERE u.home_city_slug = ci.slug
          ), 0)::int AS user_count,
          COALESCE((
            SELECT COUNT(*)::int FROM letters l WHERE l.sender_city_slug = ci.slug AND l.delivery_state NOT IN ('RECALLED', 'SHARED_LINK')
          ), 0)::int AS sent_letter_count
        FROM cities ci
        ORDER BY ci.is_major_hub DESC, ci.lod_tier ASC, ci.name ASC
      `),
      db.execute<{
        gpo_id: string;
        gpo_code: string;
        office_name: string;
        city_slug: string;
        city_name: string;
        country_code: string;
        postal_code: string;
        office_tier: string;
        supports_steamer: boolean;
        supports_railway: boolean;
        daily_capacity: number;
        is_active: boolean;
      }>(sql`
        SELECT
          g.gpo_id,
          g.gpo_code,
          g.office_name,
          ci.slug AS city_slug,
          ci.name AS city_name,
          ci.country_code,
          g.postal_code,
          g.office_tier,
          g.supports_steamer,
          g.supports_railway,
          g.daily_capacity,
          g.is_active
        FROM gpo_offices g
        JOIN cities ci ON ci.city_id = g.city_id
        ORDER BY ci.is_major_hub DESC, g.office_tier ASC, g.office_name ASC
      `),
      db.execute<{
        item_code: string;
        collectors_count: number;
        total_collections: number;
      }>(sql`
        SELECT
          item_code,
          COUNT(*)::int AS collectors_count,
          COALESCE(SUM(collect_count), 0)::int AS total_collections
        FROM user_philatelist_ledger
        WHERE item_type = 'STAMP'
        GROUP BY item_code
      `),
      Promise.all(STAMPS.map((stamp) => checkStampAssetPresence(stamp.asset.src))),
    ]);

    const countryItems: AdminCountryItem[] = (countryRes.rows ?? []).map((row) => ({
      countryCode: row.country_code.trim(),
      name: row.name,
      historicalName: row.historical_name,
      currencyLabel: row.currency_label,
      landmassGroup: row.landmass_group,
      isActive: Boolean(row.is_active),
      cityCount: Number(row.city_count) || 0,
      gpoCount: Number(row.gpo_count) || 0,
    }));

    const cityItems: AdminCityItem[] = (cityRes.rows ?? []).map((row) => ({
      cityId: row.city_id,
      slug: row.slug,
      countryCode: row.country_code.trim(),
      regionName: row.region_name,
      name: row.name,
      historicalAlias: row.historical_alias,
      primaryPostCode: row.primary_post_code,
      isMajorHub: Boolean(row.is_major_hub),
      lodTier: Number(row.lod_tier) || 4,
      gpoCount: Number(row.gpo_count) || 0,
      activeGpoCount: Number(row.active_gpo_count) || 0,
      userCount: Number(row.user_count) || 0,
      sentLetterCount: Number(row.sent_letter_count) || 0,
    }));

    const gpoItems: AdminGpoItem[] = (gpoRes.rows ?? []).map((row) => ({
      gpoId: row.gpo_id,
      gpoCode: row.gpo_code,
      officeName: row.office_name,
      citySlug: row.city_slug,
      cityName: row.city_name,
      countryCode: row.country_code.trim(),
      postalCode: row.postal_code,
      officeTier: row.office_tier,
      supportsSteamer: Boolean(row.supports_steamer),
      supportsRailway: Boolean(row.supports_railway),
      dailyCapacity: Number(row.daily_capacity) || 0,
      isActive: Boolean(row.is_active),
    }));

    const ledgerMap = new Map<string, { collectors: number; total: number }>();
    for (const row of stampLedgerRes.rows ?? []) {
      ledgerMap.set(row.item_code, {
        collectors: Number(row.collectors_count) || 0,
        total: Number(row.total_collections) || 0,
      });
    }

    const stampItems: AdminStampItem[] = STAMPS.map((stamp, idx) => {
      const ledger = ledgerMap.get(stamp.id);
      return {
        id: stamp.id,
        label: stamp.label,
        sub: stamp.sub,
        denomination: stamp.denomination,
        series: stamp.series,
        color: stamp.color,
        assetSrc: stamp.asset.src,
        assetWidth: stamp.asset.width,
        assetHeight: stamp.asset.height,
        assetPresent: assetChecks[idx] ?? null,
        district: stamp.district ?? null,
        division: stamp.division ?? null,
        collectorsCount: ledger?.collectors ?? 0,
        totalCollections: ledger?.total ?? 0,
      };
    });

    const warnings: string[] = [];
    const citiesWithoutGpo = cityItems.filter((c) => c.gpoCount === 0);
    if (citiesWithoutGpo.length > 0) {
      warnings.push(
        `${citiesWithoutGpo.length} city hub(s) have no GPO office attached (${citiesWithoutGpo.slice(0, 3).map((c) => c.name).join(', ')}).`
      );
    }
    const activeUsersWithoutActiveGpo = cityItems.filter(
      (c) => c.userCount > 0 && c.activeGpoCount === 0
    );
    if (activeUsersWithoutActiveGpo.length > 0) {
      warnings.push(
        `${activeUsersWithoutActiveGpo.length} city hub(s) with registered users have zero active GPO offices.`
      );
    }
    const missingAssets = stampItems.filter((s) => s.assetPresent === false);
    if (missingAssets.length > 0) {
      warnings.push(
        `${missingAssets.length} registered stamp asset(s) are missing from public/.`
      );
    }

    const totalStampCollections = stampItems.reduce((sum, s) => sum + s.totalCollections, 0);
    const stampsCollectedDistinct = stampItems.filter((s) => s.collectorsCount > 0).length;

    return {
      checkedAt,
      summary: {
        countriesTotal: countryItems.length,
        countriesActive: countryItems.filter((c) => c.isActive).length,
        citiesTotal: cityItems.length,
        majorHubsCount: cityItems.filter((c) => c.isMajorHub).length,
        gpoTotal: gpoItems.length,
        gpoActive: gpoItems.filter((g) => g.isActive).length,
        stampsRegistered: stampItems.length,
        stampsCollectedDistinct,
        totalStampCollections,
      },
      countries: countryItems,
      cities: cityItems,
      gpoOffices: gpoItems,
      stamps: stampItems,
      warnings,
    };
  });
}

export async function setCountryActive(
  countryCode: string,
  isActive: boolean
): Promise<boolean> {
  return withDbSession(async () => {
    const updated = await db
      .update(countries)
      .set({ isActive })
      .where(eq(countries.countryCode, countryCode.toUpperCase()))
      .returning({ countryCode: countries.countryCode });
    return updated.length > 0;
  });
}

export async function setGpoActive(gpoId: string, isActive: boolean): Promise<boolean> {
  return withDbSession(async () => {
    const updated = await db
      .update(gpoOffices)
      .set({ isActive })
      .where(eq(gpoOffices.gpoId, gpoId))
      .returning({ gpoId: gpoOffices.gpoId });
    return updated.length > 0;
  });
}
