import type { Metadata } from 'next';
import { PostalDeskApp } from '@/components/PostalDeskApp';

export const metadata: Metadata = {
  title: 'Profile',
  robots: { index: false, follow: false },
  description: 'View your correspondent profile, PO Box calling card, and signature stationery.',
};

export default function ProfilePage() {
  return <PostalDeskApp initialTab="profile" />;
}
