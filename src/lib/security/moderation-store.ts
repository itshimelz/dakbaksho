import { desc, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { contentModerationTerms } from '@/db/schema';
import {
  compileModerationRules,
  evaluateFieldsModeration,
  evaluateTextModeration,
  normalizeModerationTerm,
  type CompiledModerationRule,
  type ModerationCategory,
  type ModerationDecision,
  type ModerationMatchMode,
  type ModerationRule,
  type ModerationScope,
  type ModerationSeverity,
  type ModerationTarget,
} from './moderation';
import { DEFAULT_MODERATION_SEEDS } from './moderation-defaults';

const CACHE_TTL_MS = 60 * 1000;
const WATERMARK_CHECK_MS = 5 * 1000;

let cachedRules: CompiledModerationRule[] | null = null;
let cachedAtMs = 0;
let cachedWatermark: string | null = null;
let lastWatermarkCheckMs = 0;
let inFlightLoad: Promise<CompiledModerationRule[]> | null = null;

function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: string; cause?: { code?: string } };
  return record.code === '42P01' || record.cause?.code === '42P01';
}

function buildFallbackCompiledRules(): CompiledModerationRule[] {
  const seen = new Set<string>();
  const rules: ModerationRule[] = [];
  for (const seed of DEFAULT_MODERATION_SEEDS) {
    const normalizedTerm = normalizeModerationTerm(seed.term);
    if (!normalizedTerm || seen.has(normalizedTerm)) continue;
    seen.add(normalizedTerm);
    rules.push({
      term: seed.term,
      normalizedTerm,
      category: seed.category,
      matchMode: seed.matchMode,
      scope: seed.scope,
      severity: seed.severity,
      isActive: true,
    });
  }
  return compileModerationRules(rules);
}

export function invalidateModerationCache(): void {
  cachedRules = null;
  cachedAtMs = 0;
  cachedWatermark = null;
  lastWatermarkCheckMs = 0;
  inFlightLoad = null;
}

async function fetchActiveRulesWatermark(): Promise<string> {
  const [row] = await db
    .select({
      activeCount: sql<number>`COUNT(*)::int`,
      maxUpdatedAt: sql<string | null>`MAX(${contentModerationTerms.updatedAt})::text`,
    })
    .from(contentModerationTerms)
    .where(eq(contentModerationTerms.isActive, true));
  return `${row?.activeCount ?? 0}|${row?.maxUpdatedAt ?? ''}`;
}

export async function getActiveModerationRules(
  options: { forceFresh?: boolean } = {}
): Promise<CompiledModerationRule[]> {
  const now = Date.now();
  if (!options.forceFresh && cachedRules && now - cachedAtMs < CACHE_TTL_MS) {
    if (now - lastWatermarkCheckMs < WATERMARK_CHECK_MS) {
      return cachedRules;
    }
    try {
      const watermark = await fetchActiveRulesWatermark();
      lastWatermarkCheckMs = Date.now();
      if (watermark === cachedWatermark) {
        return cachedRules;
      }
    } catch (err) {
      if (isMissingTableError(err)) {
        const fallback = buildFallbackCompiledRules();
        cachedRules = fallback;
        cachedAtMs = Date.now();
        cachedWatermark = null;
        lastWatermarkCheckMs = cachedAtMs;
        return fallback;
      }
      throw err;
    }
  }

  if (!options.forceFresh && inFlightLoad) {
    return inFlightLoad;
  }

  const loader = (async () => {
    try {
      const [rows, watermark] = await Promise.all([
        db
          .select({
            termId: contentModerationTerms.termId,
            term: contentModerationTerms.term,
            normalizedTerm: contentModerationTerms.normalizedTerm,
            category: contentModerationTerms.category,
            matchMode: contentModerationTerms.matchMode,
            scope: contentModerationTerms.scope,
            severity: contentModerationTerms.severity,
            isActive: contentModerationTerms.isActive,
          })
          .from(contentModerationTerms)
          .where(eq(contentModerationTerms.isActive, true)),
        fetchActiveRulesWatermark(),
      ]);

      const compiled = compileModerationRules(
        rows.map((row) => ({
          termId: row.termId,
          term: row.term,
          normalizedTerm: row.normalizedTerm,
          category: row.category as ModerationCategory,
          matchMode: row.matchMode as ModerationMatchMode,
          scope: row.scope as ModerationScope,
          severity: row.severity as ModerationSeverity,
          isActive: row.isActive,
        }))
      );
      const loadedAt = Date.now();
      cachedRules = compiled;
      cachedAtMs = loadedAt;
      cachedWatermark = watermark;
      lastWatermarkCheckMs = loadedAt;
      return compiled;
    } catch (err) {
      if (isMissingTableError(err)) {
        const fallback = buildFallbackCompiledRules();
        const loadedAt = Date.now();
        cachedRules = fallback;
        cachedAtMs = loadedAt;
        cachedWatermark = null;
        lastWatermarkCheckMs = loadedAt;
        return fallback;
      }
      throw err;
    } finally {
      inFlightLoad = null;
    }
  })();

  inFlightLoad = loader;
  return loader;
}

export async function checkNameModeration(
  fields: Record<string, string | null | undefined>
): Promise<ModerationDecision> {
  const rules = await getActiveModerationRules();
  return evaluateFieldsModeration(fields, rules, 'NAMES');
}

export async function checkLetterModeration(
  fields: Record<string, string | null | undefined>
): Promise<ModerationDecision> {
  const rules = await getActiveModerationRules();
  return evaluateFieldsModeration(fields, rules, 'LETTERS');
}

export async function testTextAgainstActiveRules(
  text: string,
  target: ModerationTarget
): Promise<ModerationDecision> {
  const rules = await getActiveModerationRules({ forceFresh: true });
  return evaluateTextModeration(text, rules, target);
}

export interface ModerationTermRecord {
  termId: string;
  term: string;
  normalizedTerm: string;
  category: ModerationCategory;
  matchMode: ModerationMatchMode;
  scope: ModerationScope;
  severity: ModerationSeverity;
  isActive: boolean;
  notes: string | null;
  createdByEmail: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function listModerationTerms(): Promise<ModerationTermRecord[]> {
  const rows = await db
    .select({
      termId: contentModerationTerms.termId,
      term: contentModerationTerms.term,
      normalizedTerm: contentModerationTerms.normalizedTerm,
      category: contentModerationTerms.category,
      matchMode: contentModerationTerms.matchMode,
      scope: contentModerationTerms.scope,
      severity: contentModerationTerms.severity,
      isActive: contentModerationTerms.isActive,
      notes: contentModerationTerms.notes,
      createdByEmail: contentModerationTerms.createdByEmail,
      createdAt: contentModerationTerms.createdAt,
      updatedAt: contentModerationTerms.updatedAt,
    })
    .from(contentModerationTerms)
    .orderBy(desc(contentModerationTerms.createdAt));

  return rows.map((row) => ({
    termId: row.termId,
    term: row.term,
    normalizedTerm: row.normalizedTerm,
    category: row.category as ModerationCategory,
    matchMode: row.matchMode as ModerationMatchMode,
    scope: row.scope as ModerationScope,
    severity: row.severity as ModerationSeverity,
    isActive: row.isActive,
    notes: row.notes,
    createdByEmail: row.createdByEmail,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function seedDefaultModerationTerms(
  createdByEmail: string
): Promise<{ inserted: number; totalSeeds: number }> {
  const values: Array<{
    term: string;
    normalizedTerm: string;
    category: ModerationCategory;
    matchMode: ModerationMatchMode;
    scope: ModerationScope;
    severity: ModerationSeverity;
    isActive: boolean;
    notes: string | null;
    createdByEmail: string;
  }> = [];

  const seen = new Set<string>();
  for (const seed of DEFAULT_MODERATION_SEEDS) {
    const normalizedTerm = normalizeModerationTerm(seed.term);
    if (!normalizedTerm || seen.has(normalizedTerm)) continue;
    seen.add(normalizedTerm);
    values.push({
      term: seed.term,
      normalizedTerm,
      category: seed.category,
      matchMode: seed.matchMode,
      scope: seed.scope,
      severity: seed.severity,
      isActive: true,
      notes: seed.notes ?? 'Starter safety pack',
      createdByEmail,
    });
  }

  if (values.length === 0) {
    return { inserted: 0, totalSeeds: 0 };
  }

  const inserted = await db
    .insert(contentModerationTerms)
    .values(values)
    .onConflictDoNothing({ target: contentModerationTerms.normalizedTerm })
    .returning({ termId: contentModerationTerms.termId });

  invalidateModerationCache();
  return { inserted: inserted.length, totalSeeds: values.length };
}
