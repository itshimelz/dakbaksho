import type { Metadata } from 'next';
import { PostalDeskApp } from '@/components/PostalDeskApp';

export const metadata: Metadata = {
  title: 'Letterbox',
  robots: { index: false, follow: false },
  description: 'Read delivered correspondence in your Dakbaksho letterbox.',
};

export default function LetterboxPage() {
  return <PostalDeskApp initialTab="letterbox" />;
}
