import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { withDbSession } from '@/db';
import { auth } from '@/lib/auth';
import {
  SEALED_CLAIM_COOKIE_NAME,
  getClaimTokenForSlug,
} from '@/lib/postal/shared-link-claim';
import { buildShareUrl } from '@/lib/postal/shared-link-utils';
import { getCachedPublicSealedLink } from '@/lib/postal/shared-links';
import { SealedLinkViewer } from '@/components/share/SealedLinkViewer';

export const dynamic = 'force-dynamic';

const loadSealedLink = cache(
  (slug: string, claimToken: string | null, viewerUserId: string | null) =>
    withDbSession(() => getCachedPublicSealedLink(slug, claimToken, viewerUserId))
);

async function resolveViewerContext(slug: string): Promise<{
  claimToken: string | null;
  viewerUserId: string | null;
}> {
  const cookieStore = await cookies();
  const rawClaimCookie = cookieStore.get(SEALED_CLAIM_COOKIE_NAME)?.value ?? null;
  const claimToken = getClaimTokenForSlug(rawClaimCookie, slug);
  let viewerUserId: string | null = null;
  try {
    const reqHeaders = await headers();
    viewerUserId = (await auth.api.getSession({ headers: reqHeaders }))?.user?.id ?? null;
  } catch {
    viewerUserId = null;
  }
  return { claimToken, viewerUserId };
}

import {
  DEFAULT_OG_IMAGE_URL,
  OG_APP_URL,
  buildDefaultOgImage,
} from '@/lib/seo/og';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { claimToken, viewerUserId } = await resolveViewerContext(slug);
  const result = await loadSealedLink(slug, claimToken, viewerUserId);

  const shareUrl = buildShareUrl(slug);
  const robots = { index: false, follow: false, nocache: true, noarchive: true };

  if (result.status !== 'ok') {
    const title =
      result.status === 'revoked'
        ? 'Sealed Letter Unavailable · Dakbaksho'
        : 'Private Sealed Letter · Dakbaksho';
    const description =
      result.status === 'revoked'
        ? 'This sealed Dakbaksho letter link is no longer active.'
        : 'A personal wax-sealed letter on Dakbaksho.';
    return {
      title,
      description,
      robots,
      openGraph: {
        title,
        description,
        url: shareUrl,
        siteName: 'Dakbaksho',
        locale: 'en_US',
        type: 'website',
        images: [buildDefaultOgImage(title)],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [DEFAULT_OG_IMAGE_URL],
      },
    };
  }

  const isPublic = result.payload.accessMode === 'PUBLIC';

  if (!isPublic) {
    const title = 'Private Sealed Letter · Dakbaksho';
    const description = result.payload.locked
      ? 'A private 1-to-1 wax-sealed letter is waiting to unlock on Dakbaksho.'
      : 'A private 1-to-1 wax-sealed letter on Dakbaksho. Open the link to view.';
    return {
      title,
      description,
      robots,
      openGraph: {
        title,
        description,
        url: shareUrl,
        siteName: 'Dakbaksho',
        locale: 'en_US',
        type: 'website',
        images: [buildDefaultOgImage(title)],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [DEFAULT_OG_IMAGE_URL],
      },
    };
  }

  const sender = result.payload.senderDisplayName;
  const recipientPart = result.payload.recipientLabel
    ? ` for ${result.payload.recipientLabel}`
    : '';
  const title = `A sealed letter from ${sender}${recipientPart}`;
  const description = result.payload.locked
    ? 'A public wax-sealed Dakbaksho letter is waiting for its seal to unlock.'
    : 'Break the wax seal to read this public Dakbaksho letter.';
  const ogImageUrl = `${OG_APP_URL}/api/share/${encodeURIComponent(slug)}/og`;

  return {
    title,
    description,
    robots,
    openGraph: {
      title,
      description,
      url: shareUrl,
      siteName: 'Dakbaksho',
      locale: 'en_US',
      type: 'article',
      images: [
        {
          url: ogImageUrl,
          secureUrl: ogImageUrl,
          width: 1200,
          height: 630,
          type: 'image/png',
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function SealedLinkPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { claimToken, viewerUserId } = await resolveViewerContext(slug);
  const result = await loadSealedLink(slug, claimToken, viewerUserId);

  if (result.status === 'missing') {
    notFound();
  }

  if (result.status === 'revoked') {
    return <SealedLinkViewer initialState="revoked" initialPayload={null} />;
  }

  if (result.status === 'claimed') {
    return <SealedLinkViewer initialState="claimed" initialPayload={null} />;
  }

  if (result.status === 'frozen') {
    return <SealedLinkViewer initialState="frozen" initialPayload={null} />;
  }

  return <SealedLinkViewer initialState="ok" initialPayload={result.payload} />;
}
