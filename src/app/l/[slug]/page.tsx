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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { claimToken, viewerUserId } = await resolveViewerContext(slug);
  const result = await loadSealedLink(slug, claimToken, viewerUserId);

  const shareUrl = buildShareUrl(slug);
  const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || 'https://dakbaksho.org').replace(/\/+$/, '');
  const fallbackOgUrl = `${appOrigin}/og-image.jpg`;

  if (result.status === 'claimed' || result.status === 'frozen') {
    const title = 'Private Sealed Letter · Dakbaksho';
    const description = 'A personal wax-sealed letter on Dakbaksho.';
    return {
      title,
      description,
      robots: { index: false, follow: false },
      openGraph: {
        title,
        description,
        url: shareUrl,
        siteName: 'Dakbaksho',
        type: 'website',
        images: [{ url: fallbackOgUrl, secureUrl: fallbackOgUrl, width: 1024, height: 1024, type: 'image/jpeg', alt: 'Dakbaksho' }],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [fallbackOgUrl],
      },
    };
  }

  if (result.status !== 'ok') {
    return {
      title: 'Sealed Letter · Dakbaksho',
      robots: { index: false, follow: false },
    };
  }

  if (result.payload.alreadyOpened) {
    const title = 'Sealed Letter · Dakbaksho';
    const description = 'A personal wax-sealed letter on Dakbaksho.';
    return {
      title,
      description,
      robots: { index: false, follow: false },
      openGraph: {
        title,
        description,
        url: shareUrl,
        siteName: 'Dakbaksho',
        type: 'website',
        images: [{ url: fallbackOgUrl, secureUrl: fallbackOgUrl, width: 1024, height: 1024, type: 'image/jpeg', alt: 'Dakbaksho' }],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [fallbackOgUrl],
      },
    };
  }

  const sender = result.payload.senderDisplayName;
  const recipientPart = result.payload.recipientLabel
    ? ` for ${result.payload.recipientLabel}`
    : '';
  const title = `A sealed letter from ${sender}${recipientPart}`;
  const description = result.payload.locked
    ? 'A wax-sealed Dakbaksho letter is waiting for its seal to unlock.'
    : 'Break the wax seal to read this personal Dakbaksho letter.';
  const ogImageUrl = `${appOrigin}/api/share/${encodeURIComponent(slug)}/og`;

  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      url: shareUrl,
      siteName: 'Dakbaksho',
      locale: 'en_US',
      type: 'website',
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
