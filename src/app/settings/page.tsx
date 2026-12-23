import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PostalDeskApp } from '@/components/PostalDeskApp';
import { getInitialDeskUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Settings',
  robots: { index: false, follow: false },
  description: 'Customize Dakbaksho display, stationery defaults, privacy, and account preferences.',
};

export default async function SettingsPage() {
  const initialUser = await getInitialDeskUser();
  if (!initialUser) {
    redirect('/login?next=/settings');
  }
  return <PostalDeskApp initialTab="settings" initialUser={initialUser} />;
}
