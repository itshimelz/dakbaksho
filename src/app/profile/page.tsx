import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PostalDeskApp } from '@/components/PostalDeskApp';
import { getInitialDeskUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Profile',
  robots: { index: false, follow: false },
  description: 'View your correspondent profile, PO Box calling card, and signature stationery.',
};

export default async function ProfilePage() {
  const initialUser = await getInitialDeskUser();
  if (!initialUser) {
    redirect('/login?next=/profile');
  }
  return <PostalDeskApp initialTab="profile" initialUser={initialUser} />;
}
