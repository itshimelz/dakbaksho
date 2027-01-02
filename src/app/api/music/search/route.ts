import { NextRequest, NextResponse } from 'next/server';
import { CACHE_CONTROL, getClientIp, withCacheControl } from '@/lib/security/http';
import { checkRateLimit } from '@/lib/security/rate-limit';
import type { AttachedMusicTrack } from '@/types/postal';

interface ItunesResultItem {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

interface MusicCacheEntry {
  tracks: AttachedMusicTrack[];
  expiresAt: number;
}

const MUSIC_CACHE_MAX = 250;
const MUSIC_CACHE_TTL_MS = 30 * 60_000;
const UPSTREAM_TIMEOUT_MS = 6_000;

const globalMusicCache = globalThis as unknown as {
  musicSearchCache?: Map<string, MusicCacheEntry>;
  musicSearchInFlight?: Map<string, Promise<AttachedMusicTrack[]>>;
};

function getMusicCache(): Map<string, MusicCacheEntry> {
  return (globalMusicCache.musicSearchCache ??= new Map());
}

function getMusicInFlight(): Map<string, Promise<AttachedMusicTrack[]>> {
  return (globalMusicCache.musicSearchInFlight ??= new Map());
}

function readCachedTracks(key: string): AttachedMusicTrack[] | null {
  const cache = getMusicCache();
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  cache.delete(key);
  cache.set(key, entry);
  return entry.tracks;
}

function writeCachedTracks(key: string, tracks: AttachedMusicTrack[]): void {
  const cache = getMusicCache();
  if (cache.size >= MUSIC_CACHE_MAX) {
    const now = Date.now();
    for (const [k, v] of cache) {
      if (v.expiresAt <= now) cache.delete(k);
    }
    if (cache.size >= MUSIC_CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
  }
  cache.set(key, {
    tracks,
    expiresAt: Date.now() + MUSIC_CACHE_TTL_MS,
  });
}

function isAllowedItunesHost(rawUrl: string, kind: 'preview' | 'artwork'): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (kind === 'preview') {
      return host.endsWith('.itunes.apple.com') || host.endsWith('.mzstatic.com');
    }
    return host.endsWith('.mzstatic.com');
  } catch {
    return false;
  }
}

async function fetchItunesTracks(q: string): Promise<AttachedMusicTrack[]> {
  const upstreamUrl = new URL('https://itunes.apple.com/search');
  upstreamUrl.searchParams.set('term', q);
  upstreamUrl.searchParams.set('media', 'music');
  upstreamUrl.searchParams.set('entity', 'song');
  upstreamUrl.searchParams.set('limit', '8');

  const upstream = await fetch(upstreamUrl.toString(), {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (!upstream.ok) {
    throw new Error(`Upstream status ${upstream.status}`);
  }

  const data = (await upstream.json()) as { results?: ItunesResultItem[] };
  const results = Array.isArray(data.results) ? data.results : [];

  const tracks: AttachedMusicTrack[] = [];
  for (const item of results) {
    const previewUrl = item.previewUrl?.replace(/^http:/i, 'https:') ?? '';
    const artworkUrl = (item.artworkUrl100 || item.artworkUrl60 || '').replace(/^http:/i, 'https:');
    const title = item.trackName?.trim() ?? '';
    const artist = item.artistName?.trim() ?? '';
    if (!item.trackId || !title || !artist || !previewUrl || !artworkUrl) continue;
    if (!isAllowedItunesHost(previewUrl, 'preview') || !isAllowedItunesHost(artworkUrl, 'artwork')) {
      continue;
    }
    tracks.push({
      trackId: String(item.trackId),
      title: title.slice(0, 140),
      artist: artist.slice(0, 140),
      artworkUrl,
      previewUrl,
      durationMs: 30000,
    });
  }
  return tracks;
}

async function handleGet(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`rl:music:${ip}`, 30, 0.5);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many music searches. Please wait a moment.' },
      { status: 429, headers: { 'Retry-After': '60' } }
    );
  }

  const q = (req.nextUrl.searchParams.get('q') ?? '').trim();
  if (q.length < 2) {
    return NextResponse.json({ tracks: [] }, { status: 200 });
  }
  if (q.length > 100) {
    return NextResponse.json({ error: 'Search query is too long.' }, { status: 400 });
  }

  const cacheKey = q.toLowerCase();
  const cached = readCachedTracks(cacheKey);
  if (cached) {
    return NextResponse.json(
      { tracks: cached },
      {
        status: 200,
        headers: {
          'Cache-Control': CACHE_CONTROL.publicMedium,
          'X-Cache': 'HIT',
        },
      }
    );
  }

  try {
    const inFlight = getMusicInFlight();
    let pending = inFlight.get(cacheKey);
    if (!pending) {
      pending = fetchItunesTracks(q)
        .then((tracks) => {
          writeCachedTracks(cacheKey, tracks);
          return tracks;
        })
        .finally(() => {
          if (inFlight.get(cacheKey) === pending) {
            inFlight.delete(cacheKey);
          }
        });
      inFlight.set(cacheKey, pending);
    }

    const tracks = await pending;
    return NextResponse.json(
      { tracks },
      {
        status: 200,
        headers: {
          'Cache-Control': CACHE_CONTROL.publicMedium,
          'X-Cache': 'MISS',
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: 'Could not search music catalog right now.' },
      { status: 502 }
    );
  }
}

export async function GET(req: NextRequest) {
  return withCacheControl(await handleGet(req), CACHE_CONTROL.privateNoStore);
}
