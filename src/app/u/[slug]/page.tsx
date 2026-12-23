import type { Metadata } from 'next';
import React from 'react';
import { notFound } from 'next/navigation';
import { and, eq, or, sql } from 'drizzle-orm';
import { db, withDbSession } from '@/db';
import { users } from '@/db/schema';
import { getCityById } from '@/lib/constants/cities';
import { formatPostalEmail } from '@/lib/postal/handles';
import { getInitials } from '@/lib/postal/transit';
import { getReceivingPolicyMeta } from '@/lib/postal/profile-utils';
import type { PostcardRenderSpec } from '@/lib/postal/postcard-renderer';
import { PublicPostcardFlip } from '@/components/profile/PublicPostcardFlip';
import type { FrameStyleId, InkColorId, LetterFontId, PaperStockId } from '@/types/postal';

export const dynamic = 'force-dynamic';

async function findPublicCorrespondent(slug: string) {
  const raw = decodeURIComponent(slug || '').trim();
  if (!raw || raw.length > 100) return null;

  const normalizedHandle = raw.toLowerCase().replace(/^@/, '').replace(/@dakbaksho\.org$/i, '');
  const normalizedPoBox = raw.toUpperCase();

  return withDbSession(async () => {
    const [found] = await db
      .select({
        name: users.name,
        poBoxCode: users.poBoxCode,
        handle: users.handle,
        hideHandle: users.hideHandle,
        homeCitySlug: users.homeCitySlug,
        defaultPaper: users.defaultPaper,
        defaultFrame: users.defaultFrame,
        defaultInk: users.defaultInk,
        defaultFont: users.defaultFont,
        receivingPolicy: users.receivingPolicy,
        allowAnonymousMail: users.allowAnonymousMail,
        nameVisibility: users.nameVisibility,
        e2eeEnabled: users.e2eeEnabled,
        publicKeyJwk: users.publicKeyJwk,
        status: users.status,
      })
      .from(users)
      .where(
        and(
          eq(users.status, 'ACTIVE'),
          or(
            sql`UPPER(${users.poBoxCode}) = ${normalizedPoBox}`,
            and(
              eq(users.hideHandle, false),
              eq(users.handleCanonical, normalizedHandle)
            )
          )
        )
      )
      .limit(1);
    return found ?? null;
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const row = await findPublicCorrespondent(slug);
  if (!row) {
    return {
      title: 'Calling Card Not Found',
      robots: { index: false, follow: false },
    };
  }
  const city = getCityById(row.homeCitySlug || 'dhaka');
  const displayName = row.nameVisibility === 'ONLY_ME' ? 'PO Box Correspondent' : row.name;
  const visibleHandle = row.handle && !row.hideHandle ? formatPostalEmail(row.handle) : null;
  const addressLabel = visibleHandle ? `${visibleHandle} · ${row.poBoxCode}` : row.poBoxCode;
  const description = `Write a slow letter to ${displayName} (${addressLabel}) in ${city.name} via Dakbaksho.`;
  const canonicalPath = `/u/${encodeURIComponent(row.poBoxCode)}`;
  return {
    title: `${displayName} (${row.poBoxCode})`,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: 'profile',
      title: `${displayName} — Dakbaksho Calling Card`,
      description,
      url: canonicalPath,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${displayName} — Dakbaksho Calling Card`,
      description,
    },
  };
}

export default async function PublicCallingCardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const row = await findPublicCorrespondent(slug);

  if (!row) {
    notFound();
  }

  const city = getCityById(row.homeCitySlug || 'dhaka');
  const visibleHandle = row.handle && !row.hideHandle ? formatPostalEmail(row.handle) : null;
  const deliverableAddress = visibleHandle || row.poBoxCode;
  const displayName = row.nameVisibility === 'ONLY_ME' ? 'PO Box Correspondent' : row.name;
  const policyMeta = getReceivingPolicyMeta(row.receivingPolicy);
  const hasE2ee = Boolean(row.e2eeEnabled && row.publicKeyJwk);
  const composeHref = `/?to=${encodeURIComponent(deliverableAddress)}`;
  const canonicalUrl = `https://dakbaksho.org/u/${encodeURIComponent(row.poBoxCode)}`;

  const spec: PostcardRenderSpec = {
    name: displayName,
    cityLabel: city.name,
    rankTitle: 'Dakbaksho Correspondent',
    bio: policyMeta.description,
    poBox: row.poBoxCode,
    visibleHandle,
    waxColor: '#86201D',
    initials: getInitials(displayName),
    policyLabel: policyMeta.label,
    policyTone: policyMeta.tone,
    cardUrl: canonicalUrl,
    paperId: row.defaultPaper as PaperStockId,
    frameId: row.defaultFrame as FrameStyleId,
    inkId: row.defaultInk as InkColorId,
    fontId: row.defaultFont as LetterFontId,
    allowAnonymousMail: row.allowAnonymousMail,
    nameVisibility: row.nameVisibility,
    e2eeActive: hasE2ee,
    hideHandle: row.hideHandle,
  };

  return (
    <main className="public-card-page">
      <PublicPostcardFlip
        spec={spec}
        composeHref={composeHref}
        isPaused={row.receivingPolicy === 'PAUSED'}
        hasE2ee={hasE2ee}
      />
    </main>
  );
}
