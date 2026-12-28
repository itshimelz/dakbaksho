import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminDbHealthClient } from '@/components/admin/AdminDbHealthClient';
import { getAdminDbHealth } from '@/lib/admin/db-health';
import { getAdminQueueSnapshot } from '@/lib/admin/queues';
import { hasAdminPermission, resolveAdminSession } from '@/lib/admin/rbac';

export const dynamic = 'force-dynamic';

export default async function AdminHealthPage() {
  const resolution = await resolveAdminSession(await headers());
  if (resolution.status !== 'authorized') {
    redirect('/');
  }

  if (!hasAdminPermission(resolution.principal.role, 'system:read')) {
    redirect('/admin');
  }

  const [initialHealth, initialQueues] = await Promise.all([
    getAdminDbHealth(),
    getAdminQueueSnapshot(),
  ]);

  return (
    <AdminDbHealthClient
      initialHealth={initialHealth}
      initialQueues={initialQueues}
      canWrite={hasAdminPermission(resolution.principal.role, 'system:write')}
    />
  );
}
