import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PostalDeskApp } from '@/components/PostalDeskApp';
import { getInitialDeskUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Keepsakes',
  robots: { index: false, follow: false },
  description: 'Revisit archived letters saved in your personal keepsakes.',
};

export default async function KeepsakesPage() {
  const initialUser = await getInitialDeskUser();
  if (!initialUser) {
    redirect('/login?next=/keepsakes');
  }
  return <PostalDeskApp initialTab="keepsakes" initialUser={initialUser} />;
}
