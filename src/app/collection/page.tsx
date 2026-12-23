import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PostalDeskApp } from '@/components/PostalDeskApp';
import { getInitialDeskUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Collection',
  robots: { index: false, follow: false },
  description: 'Explore your Philatelist Stamp Album and city Postmark Passport.',
};

export default async function CollectionPage() {
  const initialUser = await getInitialDeskUser();
  if (!initialUser) {
    redirect('/login?next=/collection');
  }
  return <PostalDeskApp initialTab="collection" initialUser={initialUser} />;
}
