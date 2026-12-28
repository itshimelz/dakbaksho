import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminAtlasClient } from '@/components/admin/AdminAtlasClient';
import { getAdminAtlasSnapshot } from '@/lib/admin/atlas';
import { hasAdminPermission, resolveAdminSession } from '@/lib/admin/rbac';

export const dynamic = 'force-dynamic';

export default async function AdminAtlasPage() {
  const resolution = await resolveAdminSession(await headers());
  if (resolution.status !== 'authorized') {
    redirect('/');
  }

  if (!hasAdminPermission(resolution.principal.role, 'content:read')) {
    redirect('/admin');
  }

  const initialSnapshot = await getAdminAtlasSnapshot();
  return (
    <AdminAtlasClient
      initialSnapshot={initialSnapshot}
      canWrite={hasAdminPermission(resolution.principal.role, 'content:write')}
    />
  );
}
