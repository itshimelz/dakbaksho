import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminOverviewClient } from '@/components/admin/AdminOverviewClient';
import { hasAdminPermission, resolveAdminSession } from '@/lib/admin/rbac';
import { getAdminOverviewStats } from '@/lib/admin/stats';

export const dynamic = 'force-dynamic';

export default async function AdminOverviewPage() {
  const resolution = await resolveAdminSession(await headers());
  if (
    resolution.status !== 'authorized' ||
    !hasAdminPermission(resolution.principal.role, 'overview:read')
  ) {
    redirect('/');
  }

  const initialStats = await getAdminOverviewStats();
  const canViewHealth = hasAdminPermission(resolution.principal.role, 'system:read');
  return <AdminOverviewClient initialStats={initialStats} canViewHealth={canViewHealth} />;
}
