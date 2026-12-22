import type { Metadata } from 'next';
import { PostalDeskApp } from '@/components/PostalDeskApp';

export const metadata: Metadata = {
  title: 'In Transit',
  robots: { index: false, follow: false },
  description: 'Track letters currently traveling across the 1886 postal network.',
};

export default function TransitPage() {
  return <PostalDeskApp initialTab="transit" />;
}
