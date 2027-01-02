import type { Metadata } from 'next';
import { ResetPasswordView } from '@/components/auth/ResetPasswordView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Reset Password',
  description: 'Set a new password for your Dakbaksho PO Box.',
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const params = await searchParams;
  return (
    <ResetPasswordView
      token={typeof params?.token === 'string' ? params.token : null}
      errorCode={typeof params?.error === 'string' ? params.error : null}
    />
  );
}
