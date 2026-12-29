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

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

function truncateLabel(value: string, maxLength = 42): string {
  const normalized = value.trim().replace(/\s+/g, ' ');
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

function renderCard(input: {
  senderName: string;
  poBox: string;
  cityLabel: string;
  recipientLabel: string;
  waxColor: string;
  footerLabel: string;
  headlineOverride?: string;
  status: 200 | 404 | 410;
  cacheControl: string;
}) {
  const domainLabel = POSTAL_EMAIL_DOMAIN.toUpperCase();
  const safeWax = HEX_COLOR_REGEX.test(input.waxColor) ? input.waxColor : '#7A1F1F';
  const headline =
    input.headlineOverride ??
    (input.recipientLabel ? `For ${truncateLabel(input.recipientLabel, 38)}` : 'A Sealed Letter Awaits');

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#16100C',
          padding: '44px',
          fontFamily: 'serif',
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
                {truncateLabel(input.poBox, 32)}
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
              {truncateLabel(input.cityLabel, 18)}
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
            {input.senderName ? (
              <div style={{ fontSize: 24, color: '#5A4636', maxWidth: '880px', textAlign: 'center' }}>
                From {truncateLabel(input.senderName, 44)}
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
    ),
    {
      width: 1200,
      height: 630,
      status: input.status,
      headers: {
        'Cache-Control': input.cacheControl,
        'X-Robots-Tag': 'noindex, nofollow, noarchive',
        'Referrer-Policy': 'no-referrer',
      },
    }
  );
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
        headers: {
          'Cache-Control': 'private, no-store, max-age=0',
          'X-Robots-Tag': 'noindex, nofollow, noarchive',
          'Referrer-Policy': 'no-referrer',
        },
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
      cacheControl: 'private, no-store, max-age=0',
    });
  }

  const row = await withDbSession(async () => {
    const [found] = await db
      .select({
        recipientLabel: sharedLetterLinks.recipientLabel,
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
      cacheControl: 'private, no-store, max-age=0',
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
      cacheControl: 'private, no-store, max-age=0',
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
      cacheControl: 'private, no-store, max-age=0',
    });
  }

  if (row.openedAt !== null || row.claimedTokenHash !== null) {
    return renderCard({
      senderName: '',
      poBox: 'DAKBAKSHO · 1886',
      cityLabel: 'SEALED',
      recipientLabel: '',
      waxColor: '#5B4B3F',
      headlineOverride: 'Private Sealed Letter',
      footerLabel: 'THIS 1-TO-1 SEAL HAS BEEN OPENED',
      status: 200,
      cacheControl: 'private, no-store, max-age=0',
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
    footerLabel: isLocked ? 'TIMED WAX SEAL · COUNTDOWN ACTIVE' : 'TAP TO BREAK THE WAX SEAL',
    status: 200,
    cacheControl: 'private, no-store, max-age=0',
  });
}
