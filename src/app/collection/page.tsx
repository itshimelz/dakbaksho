import type { Metadata } from 'next';
import { PostalDeskApp } from '@/components/PostalDeskApp';

export const metadata: Metadata = {
  title: 'Collection',
  robots: { index: false, follow: false },
  description: 'Explore your Philatelist Stamp Album and city Postmark Passport.',
};

export default function CollectionPage() {
  return <PostalDeskApp initialTab="collection" />;
}
