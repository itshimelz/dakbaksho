import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AdminShell } from '@/components/admin/AdminShell';
import { resolveAdminSession } from '@/lib/admin/rbac';
import './admin.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'Admin Console',
    template: '%s — Admin — Dakbaksho',
  },
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const resolution = await resolveAdminSession(await headers());

  if (resolution.status !== 'authorized') {
    redirect('/');
  }

  return <AdminShell principal={resolution.principal}>{children}</AdminShell>;
}
