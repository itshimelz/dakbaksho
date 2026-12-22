import { NextRequest, NextResponse } from 'next/server';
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

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim();
  if (q.length < 2) {
    return NextResponse.json({ tracks: [] }, { status: 200 });
  }
  if (q.length > 100) {
    return NextResponse.json({ error: 'Search query is too long.' }, { status: 400 });
  }

  try {
    const upstreamUrl = new URL('https://itunes.apple.com/search');
    upstreamUrl.searchParams.set('term', q);
    upstreamUrl.searchParams.set('media', 'music');
    upstreamUrl.searchParams.set('entity', 'song');
    upstreamUrl.searchParams.set('limit', '8');

    const upstream = await fetch(upstreamUrl.toString(), {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: 'Music search is temporarily unavailable.' },
        { status: 502 }
      );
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

    return NextResponse.json(
      { tracks },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=300, s-maxage=600',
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
