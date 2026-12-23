import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminDbHealthClient } from '@/components/admin/AdminDbHealthClient';
import { getAdminDbHealth } from '@/lib/admin/db-health';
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

  const initialHealth = await getAdminDbHealth();
  return <AdminDbHealthClient initialHealth={initialHealth} />;
}
