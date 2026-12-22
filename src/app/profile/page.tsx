import type { Metadata } from 'next';
import { PostalDeskApp } from '@/components/PostalDeskApp';

export const metadata: Metadata = {
  title: 'Profile',
  robots: { index: false, follow: false },
  description: 'View your postal dossier, PO Box calling card, contacts, and stamp collection.',
};

export default function ProfilePage() {
  return <PostalDeskApp initialTab="profile" />;
}
