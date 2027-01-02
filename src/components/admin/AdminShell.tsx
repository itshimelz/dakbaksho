'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import type { AdminPermission, AdminPrincipal } from '@/lib/admin/rbac';
import { useAdminPrefetch } from '@/lib/admin/use-admin-queries';
import { ConfirmProvider } from '@/components/ui/ConfirmDialog';

interface AdminNavItem {
  href: string;
  label: string;
  exact?: boolean;
  permission?: AdminPermission;
  icon: 'overview' | 'insights' | 'users' | 'health' | 'moderation' | 'prompts' | 'releases' | 'atlas' | 'broadcasts' | 'email';
}

const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  { href: '/admin', label: 'Site Overview', exact: true, permission: 'overview:read', icon: 'overview' },
  { href: '/admin/insights', label: 'User Insights', permission: 'overview:read', icon: 'insights' },
  { href: '/admin/users', label: 'Correspondents', permission: 'users:read', icon: 'users' },
  { href: '/admin/moderation', label: 'Safety & Word Filter', permission: 'moderation:read', icon: 'moderation' },
  { href: '/admin/prompts', label: 'Postal Prompts', permission: 'content:read', icon: 'prompts' },
  { href: '/admin/atlas', label: 'Atlas & Stamps', permission: 'content:read', icon: 'atlas' },
  { href: '/admin/broadcasts', label: 'Push Broadcasts', permission: 'system:read', icon: 'broadcasts' },
  { href: '/admin/email', label: 'Email & Auth', permission: 'system:read', icon: 'email' },
  { href: '/admin/releases', label: 'Android Releases', permission: 'system:read', icon: 'releases' },
  { href: '/admin/health', label: 'DB & System Health', permission: 'system:read', icon: 'health' },
];

export function AdminShell({
  principal,
  children,
}: {
  principal: AdminPrincipal;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const prefetchRoute = useAdminPrefetch();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileNavOpen]);

  const visibleItems = ADMIN_NAV_ITEMS.filter(
    (item) => !item.permission || principal.permissions.includes(item.permission)
  );
  const activeItem = visibleItems.find((item) =>
    item.exact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  return (
    <ConfirmProvider>
      <div className="admin-root">
      <aside className={`admin-sidebar${mobileNavOpen ? ' is-open' : ''}`} aria-label="Admin control navigation">
        <div className="admin-mobile-bar">
          <div className="admin-brand-copy">
            <span className="admin-brand-title">Dakbaksho</span>
            {activeItem ? (
              <span className="admin-mobile-route-pill">{activeItem.label}</span>
            ) : null}
          </div>
          <button
            type="button"
            className="admin-mobile-toggle"
            aria-expanded={mobileNavOpen}
            aria-controls="admin-sidebar-body"
            aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'}
            onClick={() => setMobileNavOpen((prev) => !prev)}
          >
            <svg viewBox="0 0 20 20" width={20} height={20} fill="none" aria-hidden="true">
              {mobileNavOpen ? (
                <path
                  d="M5 5L15 15M15 5L5 15"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M3.5 5.5H16.5M3.5 10H16.5M3.5 14.5H16.5"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              )}
            </svg>
          </button>
        </div>

        <div className="admin-brand admin-brand-desktop">
          <div className="admin-brand-copy">
            <span className="admin-brand-title">Dakbaksho</span>
            <span className="admin-brand-sub">Postmaster Ledger</span>
          </div>
        </div>

        <div id="admin-sidebar-body" className="admin-sidebar-body">
          <nav className="admin-nav">
            <div className="admin-nav-label">Control</div>
            {visibleItems.map((item) => {
              const isActive = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`admin-nav-link${isActive ? ' active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setMobileNavOpen(false)}
                  onMouseEnter={() => {
                    if (!isActive) prefetchRoute(item.href);
                  }}
                  onFocus={() => {
                    if (!isActive) prefetchRoute(item.href);
                  }}
                >
                  {item.icon === 'overview' ? (
                    <svg className="admin-nav-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <rect x="3" y="3" width="6" height="6" stroke="currentColor" strokeWidth="1.5" />
                      <rect x="11" y="3" width="6" height="6" stroke="currentColor" strokeWidth="1.5" />
                      <rect x="3" y="11" width="6" height="6" stroke="currentColor" strokeWidth="1.5" />
                      <rect x="11" y="11" width="6" height="6" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                  ) : item.icon === 'insights' ? (
                    <svg className="admin-nav-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <path d="M3 16.5H17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      <path d="M4.5 13L8 9.2L11.2 11.4L15.8 5.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      <circle cx="15.8" cy="5.8" r="1.4" fill="currentColor" />
                    </svg>
                  ) : item.icon === 'users' ? (
                    <svg className="admin-nav-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <circle cx="7.5" cy="7" r="2.75" stroke="currentColor" strokeWidth="1.5" />
                      <path d="M2.75 16C2.75 13.38 4.88 11.25 7.5 11.25C10.12 11.25 12.25 13.38 12.25 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      <circle cx="13.5" cy="7.5" r="2" stroke="currentColor" strokeWidth="1.5" />
                      <path d="M13.75 11.6C15.72 11.86 17.25 13.55 17.25 15.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  ) : item.icon === 'prompts' ? (
                    <svg className="admin-nav-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <rect x="3.25" y="3.5" width="13.5" height="13" stroke="currentColor" strokeWidth="1.5" />
                      <path d="M6.25 7.5H13.75M6.25 10.5H13.75M6.25 13.5H10.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  ) : item.icon === 'atlas' ? (
                    <svg className="admin-nav-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.5" />
                      <ellipse cx="10" cy="10" rx="3.2" ry="7" stroke="currentColor" strokeWidth="1.35" />
                      <path d="M3.2 10H16.8" stroke="currentColor" strokeWidth="1.35" />
                    </svg>
                  ) : item.icon === 'releases' ? (
                    <svg className="admin-nav-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <rect x="5.5" y="2.5" width="9" height="15" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
                      <path d="M8.5 14.75H11.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      <path d="M10 6V10.5M10 10.5L8 8.75M10 10.5L12 8.75" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : item.icon === 'email' ? (
                    <svg className="admin-nav-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <rect x="2.75" y="4.5" width="14.5" height="11" rx="1.2" stroke="currentColor" strokeWidth="1.5" />
                      <path d="M3.5 5.5L10 10.6L16.5 5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : item.icon === 'broadcasts' ? (
                    <svg className="admin-nav-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <path d="M10 3.2C7.3 3.2 5.4 5.2 5.4 7.8V11.2L3.8 13.6H16.2L14.6 11.2V7.8C14.6 5.2 12.7 3.2 10 3.2Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                      <path d="M8.2 15.8C8.6 16.6 9.2 17 10 17C10.8 17 11.4 16.6 11.8 15.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  ) : item.icon === 'moderation' ? (
                    <svg className="admin-nav-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <path d="M10 2.5L4 5V9.8C4 13.7 6.6 16.9 10 18C13.4 16.9 16 13.7 16 9.8V5L10 2.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                      <path d="M7.5 10.2L9.2 11.9L12.8 8.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : (
                    <svg className="admin-nav-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <ellipse cx="10" cy="5" rx="6.5" ry="2.4" stroke="currentColor" strokeWidth="1.5" />
                      <path d="M3.5 5V10C3.5 11.3 6.4 12.4 10 12.4C13.6 12.4 16.5 11.3 16.5 10V5" stroke="currentColor" strokeWidth="1.5" />
                      <path d="M3.5 10V15C3.5 16.3 6.4 17.4 10 17.4C13.6 17.4 16.5 16.3 16.5 15V10" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                  )}
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="admin-sidebar-footer">
            <div className="admin-principal">
              <span className="admin-role-pill">{principal.role.replace('_', ' ')}</span>
              <span className="admin-principal-name" title={principal.name}>
                {principal.name}
              </span>
              <span className="admin-principal-email" title={principal.email}>
                {principal.email}
              </span>
            </div>
            <Link href="/" className="admin-back-link">
              Return to Desk
            </Link>
          </div>
        </div>
      </aside>

      <main className="admin-main">{children}</main>
    </div>
    </ConfirmProvider>
  );
}
