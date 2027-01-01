import type { Metadata } from 'next';
import { PostalDeskApp } from '@/components/PostalDeskApp';
import { getInitialDeskUser } from '@/lib/auth-server';
import { DEFAULT_OG_IMAGE_URL, buildDefaultOgImage } from '@/lib/seo/og';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Route Atlas',
  description: 'Explore active postal routes across the 2D and 3D Route Atlas.',
  alternates: {
    canonical: '/atlas',
  },
  openGraph: {
    siteName: 'Dakbaksho',
    locale: 'en_US',
    type: 'website',
    title: 'Route Atlas — Dakbaksho',
    description: 'Explore active postal routes across the 2D and 3D Route Atlas.',
    url: '/atlas',
    images: [buildDefaultOgImage('Route Atlas — Dakbaksho')],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Route Atlas — Dakbaksho',
    description: 'Explore active postal routes across the 2D and 3D Route Atlas.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

export default async function AtlasPage() {
  const initialUser = await getInitialDeskUser();
  return <PostalDeskApp initialTab="atlas" initialUser={initialUser} />;
}
