import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import './auth.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'Sign In',
    template: '%s — Dakbaksho',
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page-shell">
      <div className="auth-page-frame">
        <header className="auth-page-brand">
          <Link href="/" className="auth-page-brand-link">
            <span className="auth-page-eyebrow">1886 Postal Registry</span>
            <h1 className="auth-page-title">DAKBAKSHO</h1>
          </Link>
          <p className="auth-page-subtitle">
            One PO Box across mobile, web app, and desktop.
          </p>
        </header>

        <div className="auth-page-card-wrap">{children}</div>

        <footer className="auth-page-footer">
          <Link href="/" className="auth-page-footer-link">
            ← Writing Desk (Guest)
          </Link>
          <span className="auth-page-security-note">
            HttpOnly encrypted session · Zero token storage
          </span>
        </footer>
      </div>
    </div>
  );
}
