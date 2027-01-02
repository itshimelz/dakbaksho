import type { Metadata } from 'next';
import { VerifyEmailView } from '@/components/auth/VerifyEmailView';
import { getInitialDeskUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Verify Email',
  description: 'Verify your email address for Dakbaksho.',
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const user = await getInitialDeskUser();
  return (
    <VerifyEmailView
      initialEmail={user?.email ?? ''}
      initialVerified={Boolean(user?.emailVerified)}
      errorCode={typeof params?.error === 'string' ? params.error : null}
    />
  );
}
