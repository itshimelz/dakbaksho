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

export const dynamic = 'force-dynamic';

export default async function PublicCallingCardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const raw = decodeURIComponent(slug || '').trim();
  if (!raw || raw.length > 100) {
    notFound();
  }

  const normalizedHandle = raw.toLowerCase().replace(/^@/, '').replace(/@dakbaksho\.org$/i, '');
  const normalizedPoBox = raw.toUpperCase();

  const row = await withDbSession(async () => {
    const [found] = await db
      .select({
        name: users.name,
        poBoxCode: users.poBoxCode,
        handle: users.handle,
        hideHandle: users.hideHandle,
        homeCitySlug: users.homeCitySlug,
        receivingPolicy: users.receivingPolicy,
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
