import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminEmailClient } from '@/components/admin/AdminEmailClient';
import { hasAdminPermission, resolveAdminSession } from '@/lib/admin/rbac';
import { getEmailAdminSnapshot } from '@/lib/email/controls';

export const dynamic = 'force-dynamic';

export default async function AdminEmailPage() {
  const reqHeaders = await headers();
  const session = await resolveAdminSession(reqHeaders);

  if (session.status !== 'authorized') {
    redirect('/admin');
  }

  if (!hasAdminPermission(session.principal.role, 'system:read')) {
    redirect('/admin');
  }

  const initialSnapshot = await getEmailAdminSnapshot();
  const canEdit = hasAdminPermission(session.principal.role, 'system:write');

  return (
    <AdminEmailClient
      initialSnapshot={initialSnapshot}
      adminEmail={session.principal.email}
      canEdit={canEdit}
    />
  );
}
