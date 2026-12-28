import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminInsightsClient } from '@/components/admin/AdminInsightsClient';
import { getAdminInsights } from '@/lib/admin/insights';
import { hasAdminPermission, resolveAdminSession } from '@/lib/admin/rbac';

export const dynamic = 'force-dynamic';

export default async function AdminInsightsPage() {
  const resolution = await resolveAdminSession(await headers());
  if (resolution.status !== 'authorized') {
    redirect('/');
  }

  if (!hasAdminPermission(resolution.principal.role, 'overview:read')) {
    redirect('/admin');
  }

  const initialSnapshot = await getAdminInsights();
  return <AdminInsightsClient initialSnapshot={initialSnapshot} />;
}
