import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminPromptsClient } from '@/components/admin/AdminPromptsClient';
import { listAdminPrompts } from '@/lib/admin/prompts';
import { hasAdminPermission, resolveAdminSession } from '@/lib/admin/rbac';

export const dynamic = 'force-dynamic';

export default async function AdminPromptsPage() {
  const resolution = await resolveAdminSession(await headers());
  if (resolution.status !== 'authorized') {
    redirect('/');
  }

  if (!hasAdminPermission(resolution.principal.role, 'content:read')) {
    redirect('/admin');
  }

  const initialPrompts = await listAdminPrompts();
  return (
    <AdminPromptsClient
      initialPrompts={initialPrompts}
      canWrite={hasAdminPermission(resolution.principal.role, 'content:write')}
    />
  );
}
