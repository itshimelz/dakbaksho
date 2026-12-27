import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminModerationClient } from '@/components/admin/AdminModerationClient';
import { hasAdminPermission, resolveAdminSession } from '@/lib/admin/rbac';
import { listModerationTerms, type ModerationTermRecord } from '@/lib/security/moderation-store';

export const dynamic = 'force-dynamic';

export default async function AdminModerationPage() {
  const resolution = await resolveAdminSession(await headers());
  if (resolution.status !== 'authorized') {
    redirect('/');
  }

  if (!hasAdminPermission(resolution.principal.role, 'moderation:read')) {
    redirect('/admin');
  }

  let initialTerms: ModerationTermRecord[] = [];
  let migrationRequired = false;

  try {
    initialTerms = await listModerationTerms();
  } catch (err) {
    const record = err as { code?: string; cause?: { code?: string } } | null;
    if (record?.code === '42P01' || record?.cause?.code === '42P01') {
      migrationRequired = true;
    } else {
      throw err;
    }
  }

  return (
    <AdminModerationClient
      initialTerms={initialTerms}
      canWrite={hasAdminPermission(resolution.principal.role, 'moderation:write')}
      migrationRequired={migrationRequired}
    />
  );
}
