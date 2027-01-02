import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { postalPrompts } from '@/db/schema';
import { getRandomNotesByLanguage } from '@/lib/constants/random-notes';
import { CACHE_CONTROL, withCacheControl } from '@/lib/security/http';
import type { RandomNoteKind, RandomNoteLanguage, RandomNoteMood, RandomPostcardNote } from '@/types/random-notes';

const VALID_MOODS = new Set<RandomNoteMood>([
  'warm',
  'nostalgic',
  'rainy',
  'travel',
  'evening',
  'cheerful',
  'curious',
]);

function normalizeLang(raw: string | null): RandomNoteLanguage {
  return raw === 'bn' ? 'bn' : 'en';
}

function normalizeKind(raw: string | null): RandomNoteKind | undefined {
  if (raw === 'note' || raw === 'question') return raw;
  return undefined;
}

async function handleGet(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const lang = normalizeLang(searchParams.get('lang'));
  const kind = normalizeKind(searchParams.get('kind'));

  try {
    const rows = await withDbSession(async () => {
      const conditions = [eq(postalPrompts.lang, lang), eq(postalPrompts.isActive, true)];
      if (kind) {
        conditions.push(eq(postalPrompts.kind, kind));
      }
      return db
        .select({
          slug: postalPrompts.slug,
          lang: postalPrompts.lang,
          kind: postalPrompts.kind,
          mood: postalPrompts.mood,
          body: postalPrompts.body,
        })
        .from(postalPrompts)
        .where(and(...conditions))
        .limit(200);
    });

    if (rows.length > 0) {
      const prompts: RandomPostcardNote[] = rows.map((row) => ({
        id: row.slug,
        lang: row.lang === 'bn' ? 'bn' : 'en',
        kind: row.kind === 'question' ? 'question' : 'note',
        mood: VALID_MOODS.has(row.mood as RandomNoteMood) ? (row.mood as RandomNoteMood) : 'warm',
        body: row.body,
      }));
      return NextResponse.json(
        { prompts, source: 'db' },
        {
          headers: {
            'Cache-Control': CACHE_CONTROL.publicShort,
          },
        }
      );
    }
  } catch {}

  const fallback = getRandomNotesByLanguage(lang, kind);
  return NextResponse.json(
    { prompts: fallback, source: 'fallback' },
    {
      headers: {
        'Cache-Control': CACHE_CONTROL.publicShort,
      },
    }
  );
}

export async function GET(request: NextRequest) {
  return withCacheControl(await handleGet(request), CACHE_CONTROL.privateNoStore);
}
