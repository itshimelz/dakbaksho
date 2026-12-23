import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PostalDeskApp } from '@/components/PostalDeskApp';
import { getInitialDeskUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'In Transit',
  robots: { index: false, follow: false },
  description: 'Track letters currently traveling across the 1886 postal network.',
};

export default async function TransitPage() {
  const initialUser = await getInitialDeskUser();
  if (!initialUser) {
    redirect('/login?next=/transit');
  }
  return <PostalDeskApp initialTab="transit" initialUser={initialUser} />;
}
