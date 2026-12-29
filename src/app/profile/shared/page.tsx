import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PostalDeskApp } from '@/components/PostalDeskApp';
import { getInitialDeskUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Sealed Share Links',
  robots: { index: false, follow: false },
  description:
    'Manage your sealed share links, monitor open and reply status, view countdown timers, or revoke links.',
};

export default async function ProfileSharedLinksPage() {
  const initialUser = await getInitialDeskUser();
  if (!initialUser) {
    redirect('/login?next=/profile/shared');
  }
  return <PostalDeskApp initialTab="profile_shared" initialUser={initialUser} />;
}
