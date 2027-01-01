import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { letters, sharedLetterLinks, users } from '@/db/schema';
import { getCityById } from '@/lib/constants/cities';
import { POSTAL_EMAIL_DOMAIN } from '@/lib/postal/handles';
import { isValidShareSlug } from '@/lib/postal/shared-link-utils';
import { hashAnonFingerprint } from '@/lib/security/crypto';
import { getClientIp } from '@/lib/security/http';
import { checkPersistentRateLimit } from '@/lib/security/rate-limit';

export const runtime = 'nodejs';

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;
const UNSUPPORTED_OG_CHAR_REGEX = /[^\u0020-\u007E\u00A0-\u00FF\u0980-\u09FF\u2013\u2014\u2018\u2019\u201C\u201D\u2026]/g;
const OG_ROBOTS_HEADER = 'noindex, nofollow, noarchive';
const OG_NO_STORE = 'private, no-store, max-age=0';
const OG_PUBLIC_CACHE = 'public, max-age=60, must-revalidate';

type OgFontEntry = {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 700;
  style: 'normal';
};

let cachedFontsPromise: Promise<OgFontEntry[] | null> | null = null;
let cachedFallbackJpegPromise: Promise<ArrayBuffer | null> | null = null;

function toExactArrayBuffer(buf: Buffer): ArrayBuffer {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

function loadOgFonts(): Promise<OgFontEntry[] | null> {
  if (!cachedFontsPromise) {
    cachedFontsPromise = (async () => {
      try {
        const fontDir = path.join(process.cwd(), 'public', 'fonts', 'og');
        const [ebRegular, ebBold, bnRegular, bnBold] = await Promise.all([
          readFile(path.join(fontDir, 'eb_garamond_regular.ttf')),
          readFile(path.join(fontDir, 'eb_garamond_bold.ttf')),
          readFile(path.join(fontDir, 'noto_serif_bengali_regular.ttf')),
          readFile(path.join(fontDir, 'noto_serif_bengali_bold.ttf')),
        ]);
        return [
          { name: 'EB Garamond', data: toExactArrayBuffer(ebRegular), weight: 400, style: 'normal' },
          { name: 'EB Garamond', data: toExactArrayBuffer(ebBold), weight: 700, style: 'normal' },
          { name: 'Noto Serif Bengali', data: toExactArrayBuffer(bnRegular), weight: 400, style: 'normal' },
          { name: 'Noto Serif Bengali', data: toExactArrayBuffer(bnBold), weight: 700, style: 'normal' },
        ] satisfies OgFontEntry[];
      } catch (err) {
        console.error('Failed to load bundled OG fonts:', err);
        cachedFontsPromise = null;
        return null;
      }
    })();
  }
  return cachedFontsPromise;
}

function loadFallbackOgJpeg(): Promise<ArrayBuffer | null> {
  if (!cachedFallbackJpegPromise) {
    cachedFallbackJpegPromise = readFile(path.join(process.cwd(), 'public', 'og-image.jpg'))
      .then(toExactArrayBuffer)
      .catch(() => {
        cachedFallbackJpegPromise = null;
        return null;
      });
  }
  return cachedFallbackJpegPromise;
}

function sanitizeOgText(value: string, fallback = ''): string {
  const cleaned = value
    .replace(UNSUPPORTED_OG_CHAR_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

function truncateLabel(value: string, maxLength = 42): string {
  const normalized = sanitizeOgText(value);
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

function buildOgHeaders(cacheControl: string): Record<string, string> {
  return {
    'Cache-Control': cacheControl,
    'X-Robots-Tag': OG_ROBOTS_HEADER,
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  };
}

async function renderCard(input: {
  senderName: string;
  poBox: string;
  cityLabel: string;
  recipientLabel: string;
  waxColor: string;
  footerLabel: string;
  headlineOverride?: string;
  status: 200 | 404 | 410;
  cacheControl: string;
}): Promise<Response> {
  const domainLabel = POSTAL_EMAIL_DOMAIN.toUpperCase();
  const safeWax = HEX_COLOR_REGEX.test(input.waxColor) ? input.waxColor : '#7A1F1F';
  const safeRecipient = truncateLabel(input.recipientLabel, 38);
  const safeSender = truncateLabel(input.senderName, 44);
  const safePoBox = truncateLabel(input.poBox, 32) || 'DAKBAKSHO · 1886';
  const safeCity = truncateLabel(input.cityLabel, 18) || 'GPO';
  const headline =
    input.headlineOverride ??
    (safeRecipient ? `For ${safeRecipient}` : 'A Sealed Letter Awaits');
  const headers = buildOgHeaders(input.cacheControl);
  const fonts = await loadOgFonts();
  const fontFamily = fonts
    ? '"EB Garamond", "Noto Serif Bengali", serif'
    : 'serif';

  const element = (
    <div
      style={{
        width: '1200px',
        height: '630px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#16100C',
        padding: '44px',
        fontFamily,
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: '#F4ECDA',
          border: '3px solid #2A1F18',
          padding: '42px 54px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxWidth: '720px' }}>
            <span style={{ fontSize: 18, letterSpacing: 4, color: '#6E5A49' }}>
              DAKBAKSHO · SEALED DISPATCH
            </span>
            <span style={{ fontSize: 22, letterSpacing: 2, color: '#2A1F18', fontWeight: 700 }}>
              {safePoBox}
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '116px',
              height: '116px',
              borderRadius: '999px',
              border: '2px solid #6E5A49',
              color: '#574333',
              fontSize: 14,
              letterSpacing: 1.5,
              textAlign: 'center',
              padding: '8px',
            }}
          >
            {safeCity}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '16px',
            paddingLeft: '36px',
            paddingRight: '36px',
          }}
        >
          <div
            style={{
              width: '88px',
              height: '88px',
              borderRadius: '999px',
              background: safeWax,
              border: '4px solid #3D1212',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2L14.8 9.2L22 12L14.8 14.8L12 22L9.2 14.8L2 12L9.2 9.2L12 2Z"
                fill="#F5EEDD"
              />
            </svg>
          </div>
          <div
            style={{
              fontSize: 42,
              color: '#1E1510',
              fontWeight: 700,
              textAlign: 'center',
              maxWidth: '940px',
            }}
          >
            {headline}
          </div>
          {safeSender ? (
            <div style={{ fontSize: 26, color: '#5A4636', maxWidth: '880px', textAlign: 'center' }}>
              From {safeSender}
            </div>
          ) : null}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid #C8B79D',
            paddingTop: '18px',
            fontSize: 18,
            color: '#6E5A49',
            letterSpacing: 2,
          }}
        >
          <span>{input.footerLabel}</span>
          <span>{domainLabel}</span>
        </div>
      </div>
    </div>
  );

  try {
    const imgResponse = new ImageResponse(element, {
      width: 1200,
      height: 630,
      ...(fonts ? { fonts } : {}),
    });
    const pngBytes = await imgResponse.arrayBuffer();
    return new Response(pngBytes, {
      status: input.status,
      headers: {
        ...headers,
        'Content-Type': 'image/png',
      },
    });
  } catch (err) {
    console.error('OG card render failed, using static fallback:', err);
    const fallback = await loadFallbackOgJpeg();
    if (fallback) {
      return new Response(fallback, {
        status: input.status,
        headers: {
          ...headers,
          'Content-Type': 'image/jpeg',
        },
      });
    }
    return NextResponse.json(
      { error: 'Unable to render preview image.' },
      { status: 500, headers: buildOgHeaders(OG_NO_STORE) }
    );
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const ipHash = hashAnonFingerprint(getClientIp(request), 'share_og');
  const rl = await checkPersistentRateLimit(`rl:share_og:${ipHash}`, 60, 60);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many preview requests.' },
      {
        status: 429,
        headers: buildOgHeaders(OG_NO_STORE),
      }
    );
  }

  if (!isValidShareSlug(slug)) {
    return renderCard({
      senderName: '',
      poBox: 'DAKBAKSHO · 1886',
      cityLabel: 'GPO',
      recipientLabel: '',
      waxColor: '#5B4B3F',
      headlineOverride: 'Sealed Letter Not Found',
      footerLabel: 'UNAVAILABLE DISPATCH',
      status: 404,
      cacheControl: OG_NO_STORE,
    });
  }

  const row = await withDbSession(async () => {
    const [found] = await db
      .select({
        recipientLabel: sharedLetterLinks.recipientLabel,
        accessMode: sharedLetterLinks.accessMode,
        unlockAt: sharedLetterLinks.unlockAt,
        openedAt: sharedLetterLinks.openedAt,
        claimedTokenHash: sharedLetterLinks.claimedTokenHash,
        frozenAt: sharedLetterLinks.frozenAt,
        revokedAt: sharedLetterLinks.revokedAt,
        senderDisplayName: letters.senderDisplayName,
        senderCitySlug: letters.senderCitySlug,
        stationerySpec: letters.stationerySpec,
        poBoxCode: users.poBoxCode,
      })
      .from(sharedLetterLinks)
      .innerJoin(
        letters,
        and(
          eq(sharedLetterLinks.letterId, letters.letterId),
          eq(letters.deliveryState, 'SHARED_LINK')
        )
      )
      .leftJoin(users, eq(sharedLetterLinks.senderUserId, users.id))
      .where(eq(sharedLetterLinks.slug, slug))
      .limit(1);
    return found ?? null;
  });

  if (!row) {
    return renderCard({
      senderName: '',
      poBox: 'DAKBAKSHO · 1886',
      cityLabel: 'GPO',
      recipientLabel: '',
      waxColor: '#5B4B3F',
      headlineOverride: 'Sealed Letter Not Found',
      footerLabel: 'UNAVAILABLE DISPATCH',
      status: 404,
      cacheControl: OG_NO_STORE,
    });
  }

  if (row.revokedAt) {
    return renderCard({
      senderName: '',
      poBox: 'DAKBAKSHO · 1886',
      cityLabel: 'WITHDRAWN',
      recipientLabel: '',
      waxColor: '#5B4B3F',
      headlineOverride: 'Letter Withdrawn by Sender',
      footerLabel: 'THIS SEALED LINK HAS BEEN REVOKED',
      status: 410,
      cacheControl: OG_NO_STORE,
    });
  }

  if (row.frozenAt !== null) {
    return renderCard({
      senderName: '',
      poBox: 'DAKBAKSHO · 1886',
      cityLabel: 'PAUSED',
      recipientLabel: '',
      waxColor: '#5B4B3F',
      headlineOverride: 'Private Sealed Letter',
      footerLabel: 'THIS LINK IS TEMPORARILY PAUSED',
      status: 200,
      cacheControl: OG_PUBLIC_CACHE,
    });
  }

  const isPublic = row.accessMode === 'PUBLIC';

  if (!isPublic) {
    const isOpened = row.openedAt !== null || row.claimedTokenHash !== null;
    return renderCard({
      senderName: '',
      poBox: 'DAKBAKSHO · 1886',
      cityLabel: 'SEALED',
      recipientLabel: '',
      waxColor: isOpened ? '#5B4B3F' : '#86201D',
      headlineOverride: 'Private Sealed Letter',
      footerLabel: '1-TO-1 WAX-SEALED CORRESPONDENCE',
      status: 200,
      cacheControl: OG_PUBLIC_CACHE,
    });
  }

  const cityLabel = getCityById(row.senderCitySlug).name.split(' (')[0].toUpperCase();
  const isLocked = Boolean(row.unlockAt && row.unlockAt.getTime() > Date.now());

  return renderCard({
    senderName: row.senderDisplayName || 'A Dakbaksho Correspondent',
    poBox: row.poBoxCode || 'DAKBAKSHO · 1886',
    cityLabel,
    recipientLabel: row.recipientLabel || '',
    waxColor: row.stationerySpec?.waxColor || '#7A1F1F',
    footerLabel: isLocked
      ? 'TIMED WAX SEAL · COUNTDOWN ACTIVE'
      : isPublic
        ? 'PUBLIC DISPATCH · OPEN WITH LINK'
        : 'TAP TO BREAK THE WAX SEAL',
    status: 200,
    cacheControl: OG_PUBLIC_CACHE,
  });
}


export async function HEAD() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': OG_PUBLIC_CACHE,
      'X-Robots-Tag': OG_ROBOTS_HEADER,
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
