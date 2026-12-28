import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminReleasesClient } from '@/components/admin/AdminReleasesClient';
import { hasAdminPermission, resolveAdminSession } from '@/lib/admin/rbac';
import { getAdminReleaseSnapshot } from '@/lib/admin/releases';

export const dynamic = 'force-dynamic';

export default async function AdminReleasesPage() {
  const resolution = await resolveAdminSession(await headers());
  if (resolution.status !== 'authorized') {
    redirect('/');
  }

  if (!hasAdminPermission(resolution.principal.role, 'system:read')) {
    redirect('/admin');
  }

  const initialSnapshot = await getAdminReleaseSnapshot();
  return <AdminReleasesClient initialSnapshot={initialSnapshot} />;
}
