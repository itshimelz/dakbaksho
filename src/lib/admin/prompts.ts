import { desc, eq } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { postalPrompts } from '@/db/schema';
import { getAllRandomNotes } from '@/lib/constants/random-notes';
import type {
  RandomNoteKind,
  RandomNoteLanguage,
  RandomNoteMood,
} from '@/types/random-notes';

import {
  PROMPT_KINDS,
  PROMPT_LANGS,
  PROMPT_MOODS,
  type AdminPromptRecord,
} from './prompt-types';

export { PROMPT_KINDS, PROMPT_LANGS, PROMPT_MOODS, type AdminPromptRecord };

function toRecord(row: typeof postalPrompts.$inferSelect): AdminPromptRecord {
  const validMood = PROMPT_MOODS.includes(row.mood as RandomNoteMood)
    ? (row.mood as RandomNoteMood)
    : 'warm';
  return {
    promptId: row.promptId,
    slug: row.slug,
    lang: row.lang === 'bn' ? 'bn' : 'en',
    kind: row.kind === 'question' ? 'question' : 'note',
    mood: validMood,
    body: row.body,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

export function slugifyPromptInput(raw: string, fallbackPrefix: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  if (cleaned.length >= 2) return cleaned;
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${fallbackPrefix}-${Date.now().toString(36)}-${suffix}`;
}

export async function listAdminPrompts(): Promise<AdminPromptRecord[]> {
  return withDbSession(async () => {
    const rows = await db
      .select()
      .from(postalPrompts)
      .orderBy(desc(postalPrompts.createdAt));
    return rows.map(toRecord);
  });
}

export async function createAdminPrompt(input: {
  slug?: string;
  lang: RandomNoteLanguage;
  kind: RandomNoteKind;
  mood: RandomNoteMood;
  body: string;
  isActive?: boolean;
}): Promise<AdminPromptRecord> {
  const slug = input.slug?.trim()
    ? slugifyPromptInput(input.slug, `${input.lang}-${input.kind}`)
    : slugifyPromptInput(input.body, `${input.lang}-${input.kind}`);

  return withDbSession(async () => {
    const [created] = await db
      .insert(postalPrompts)
      .values({
        slug,
        lang: input.lang,
        kind: input.kind,
        mood: input.mood,
        body: input.body.trim(),
        isActive: input.isActive ?? true,
      })
      .returning();
    return toRecord(created);
  });
}

export async function bulkCreateAdminPrompts(input: {
  rawLines: string;
  lang: RandomNoteLanguage;
  kind: RandomNoteKind;
  mood: RandomNoteMood;
}): Promise<{ inserted: number; skipped: number; prompts: AdminPromptRecord[] }> {
  const bodies = input.rawLines
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 4 && line.length <= 500);

  const uniqueBodies = Array.from(new Set(bodies));
  if (uniqueBodies.length === 0) {
    const prompts = await listAdminPrompts();
    return { inserted: 0, skipped: 0, prompts };
  }

  return withDbSession(async () => {
    const stamp = Date.now().toString(36);
    const values = uniqueBodies.map((body, idx) => ({
      slug: `${input.lang}-${input.kind}-${stamp}-${idx + 1}`,
      lang: input.lang,
      kind: input.kind,
      mood: input.mood,
      body,
      isActive: true,
    }));

    const inserted = await db
      .insert(postalPrompts)
      .values(values)
      .onConflictDoNothing({ target: postalPrompts.slug })
      .returning({ promptId: postalPrompts.promptId });

    const prompts = await listAdminPrompts();
    return {
      inserted: inserted.length,
      skipped: uniqueBodies.length - inserted.length,
      prompts,
    };
  });
}

export async function seedStarterAdminPrompts(): Promise<{
  inserted: number;
  totalSeeds: number;
  prompts: AdminPromptRecord[];
}> {
  const starters = getAllRandomNotes();
  return withDbSession(async () => {
    const values = starters.map((item) => ({
      slug: item.id,
      lang: item.lang,
      kind: item.kind,
      mood: item.mood,
      body: item.body,
      isActive: true,
    }));

    const inserted = await db
      .insert(postalPrompts)
      .values(values)
      .onConflictDoNothing({ target: postalPrompts.slug })
      .returning({ promptId: postalPrompts.promptId });

    const prompts = await listAdminPrompts();
    return {
      inserted: inserted.length,
      totalSeeds: starters.length,
      prompts,
    };
  });
}

export async function updateAdminPrompt(
  promptId: string,
  patch: {
    slug?: string;
    lang?: RandomNoteLanguage;
    kind?: RandomNoteKind;
    mood?: RandomNoteMood;
    body?: string;
    isActive?: boolean;
  }
): Promise<AdminPromptRecord | null> {
  const values: Partial<typeof postalPrompts.$inferInsert> = {};
  if (patch.slug !== undefined) values.slug = slugifyPromptInput(patch.slug, 'prompt');
  if (patch.lang !== undefined) values.lang = patch.lang;
  if (patch.kind !== undefined) values.kind = patch.kind;
  if (patch.mood !== undefined) values.mood = patch.mood;
  if (patch.body !== undefined) values.body = patch.body.trim();
  if (patch.isActive !== undefined) values.isActive = patch.isActive;

  if (Object.keys(values).length === 0) {
    return withDbSession(async () => {
      const [existing] = await db
        .select()
        .from(postalPrompts)
        .where(eq(postalPrompts.promptId, promptId))
        .limit(1);
      return existing ? toRecord(existing) : null;
    });
  }

  return withDbSession(async () => {
    const [updated] = await db
      .update(postalPrompts)
      .set(values)
      .where(eq(postalPrompts.promptId, promptId))
      .returning();
    return updated ? toRecord(updated) : null;
  });
}

export async function deleteAdminPrompt(promptId: string): Promise<boolean> {
  return withDbSession(async () => {
    const deleted = await db
      .delete(postalPrompts)
      .where(eq(postalPrompts.promptId, promptId))
      .returning({ promptId: postalPrompts.promptId });
    return deleted.length > 0;
  });
}
