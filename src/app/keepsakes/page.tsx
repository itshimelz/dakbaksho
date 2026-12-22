import type { Metadata } from 'next';
import { PostalDeskApp } from '@/components/PostalDeskApp';

export const metadata: Metadata = {
  title: 'Keepsakes',
  robots: { index: false, follow: false },
  description: 'Revisit archived letters saved in your personal keepsakes.',
};

export default function KeepsakesPage() {
  return <PostalDeskApp initialTab="keepsakes" />;
}
