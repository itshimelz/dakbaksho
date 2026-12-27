import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

function safeDecodeToken(raw: string): string {
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return '';
  }
}

export default async function PrivateReplyCouponBridgePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const decoded = safeDecodeToken(token || '');
  if (!decoded || !decoded.startsWith('RC-')) {
    redirect('/');
  }
  redirect(`/?coupon=${encodeURIComponent(decoded)}`);
}
