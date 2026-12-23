import type { Metadata } from 'next';
import { PostalDeskApp } from '@/components/PostalDeskApp';
import { getInitialDeskUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Route Atlas',
  description: 'Explore active postal routes across the 2D and 3D Route Atlas.',
  alternates: {
    canonical: '/atlas',
  },
  openGraph: {
    title: 'Route Atlas — Dakbaksho',
    description: 'Explore active postal routes across the 2D and 3D Route Atlas.',
    url: '/atlas',
  },
};

export default async function AtlasPage() {
  const initialUser = await getInitialDeskUser();
  return <PostalDeskApp initialTab="atlas" initialUser={initialUser} />;
}
