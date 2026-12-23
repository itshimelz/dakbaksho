import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PostalDeskApp } from '@/components/PostalDeskApp';
import { getInitialDeskUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Letterbox',
  robots: { index: false, follow: false },
  description: 'Read delivered correspondence in your Dakbaksho letterbox.',
};

export default async function LetterboxPage() {
  const initialUser = await getInitialDeskUser();
  if (!initialUser) {
    redirect('/login?next=/letterbox');
  }
  return <PostalDeskApp initialTab="letterbox" initialUser={initialUser} />;
}
