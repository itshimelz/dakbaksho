import type { Metadata } from 'next';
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
  return <PostalDeskApp initialTab="keepsakes" initialUser={initialUser} />;
}
