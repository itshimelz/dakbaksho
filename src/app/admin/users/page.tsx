import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminUsersClient } from '@/components/admin/AdminUsersClient';
import { hasAdminPermission, resolveAdminSession } from '@/lib/admin/rbac';
import { listAdminUsers } from '@/lib/admin/users';

export const dynamic = 'force-dynamic';

export default async function AdminUsersPage() {
  const resolution = await resolveAdminSession(await headers());
  if (resolution.status !== 'authorized') {
    redirect('/');
  }

  if (!hasAdminPermission(resolution.principal.role, 'users:read')) {
    redirect('/admin');
  }

  const maskEmails =
    resolution.principal.role !== 'SUPER_ADMIN' &&
    resolution.principal.role !== 'ADMIN';
  const initialData = await listAdminUsers({
    limit: 25,
    offset: 0,
    sort: 'newest',
    maskEmails,
  });
  return (
    <AdminUsersClient
      initialData={initialData}
      canWrite={hasAdminPermission(resolution.principal.role, 'users:write')}
      viewerId={resolution.principal.userId}
    />
  );
}
