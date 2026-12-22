import type { Metadata } from 'next';
import { PostalDeskApp } from '@/components/PostalDeskApp';

export const metadata: Metadata = {
  title: 'Contacts',
  robots: { index: false, follow: false },
  description: 'Manage your mutual correspondents, contact requests, and private address book.',
};

export default function ContactsPage() {
  return <PostalDeskApp initialTab="contacts" />;
}
