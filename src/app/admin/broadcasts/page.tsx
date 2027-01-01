import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminBroadcastsClient } from '@/components/admin/AdminBroadcastsClient';
import { getAdminBroadcastSnapshot } from '@/lib/admin/broadcasts';
import { hasAdminPermission, resolveAdminSession } from '@/lib/admin/rbac';

export const dynamic = 'force-dynamic';

export default async function AdminBroadcastsPage() {
  const reqHeaders = await headers();
  const session = await resolveAdminSession(reqHeaders);

  if (session.status !== 'authorized') {
    redirect('/admin');
  }

  if (!hasAdminPermission(session.principal.role, 'system:read')) {
    redirect('/admin');
  }

  const initialSnapshot = await getAdminBroadcastSnapshot(session.principal.userId);
  const canSend = hasAdminPermission(session.principal.role, 'system:write');

  return (
    <AdminBroadcastsClient
      initialSnapshot={initialSnapshot}
      canSend={canSend}
    />
  );
}
