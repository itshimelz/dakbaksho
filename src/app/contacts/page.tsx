import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PostalDeskApp } from '@/components/PostalDeskApp';
import { getInitialDeskUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Contacts',
  robots: { index: false, follow: false },
  description: 'Manage your mutual correspondents, contact requests, and private address book.',
};

export default async function ContactsPage() {
  const initialUser = await getInitialDeskUser();
  if (!initialUser) {
    redirect('/login?next=/contacts');
  }
  return <PostalDeskApp initialTab="contacts" initialUser={initialUser} />;
}
