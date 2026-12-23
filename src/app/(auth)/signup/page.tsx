import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { StandaloneAuthView } from '@/components/auth/StandaloneAuthView';
import { getInitialDeskUser } from '@/lib/auth-server';
import { sanitizeRedirectPath } from '@/lib/security/session-sync';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Create Account',
  description: 'Register a permanent Dakbaksho PO Box.',
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const safeNext = sanitizeRedirectPath(params?.next, '/profile');
  const existingUser = await getInitialDeskUser();
  if (existingUser) {
    redirect(safeNext);
  }

  return <StandaloneAuthView mode="signup" nextPath={safeNext} />;
}
