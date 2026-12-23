import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PostalDeskApp } from '@/components/PostalDeskApp';
import { getInitialDeskUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Edit Profile',
  robots: { index: false, follow: false },
  description: 'Edit your Dakbaksho display name, home post office, bio, wax seal, handle visibility, and mail privacy preferences.',
};

export default async function EditProfilePage() {
  const initialUser = await getInitialDeskUser();
  if (!initialUser) {
    redirect('/login?next=/profile/edit');
  }
  return <PostalDeskApp initialTab="profile_edit" initialUser={initialUser} />;
}
