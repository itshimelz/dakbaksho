import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeftIcon } from '@/components/icons/PostalIcons';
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
        <aside className="auth-brand-panel">
          <div className="auth-brand-top">
            <Link href="/" className="auth-page-brand-link" aria-label="Dakbaksho home">
              <span className="auth-brand-crest-frame">
                <img
                  src="/assets/images/pillar-postbox.webp?v=2"
                  alt="Dakbaksho crest"
                  width={52}
                  height={52}
                  className="auth-brand-crest-img"
                  decoding="async"
                />
              </span>
              <span className="auth-brand-wordmark">
                <span className="auth-page-eyebrow">Est. 1886 · Postal Registry</span>
                <h1 className="auth-page-title">DAKBAKSHO</h1>
              </span>
            </Link>
            <p className="auth-page-subtitle">
              Slow letters carried by real distance.
            </p>
          </div>

          <ul className="auth-brand-pillars" aria-label="Dakbaksho philosophy">
            <li>Permanent PO Box</li>
            <li>Distance-paced transit</li>
            <li>Wax-sealed privacy</li>
          </ul>

          <div className="auth-brand-footer-desktop">
            <Link href="/" className="auth-page-footer-link">
              <ArrowLeftIcon className="btn-svg-ico btn-ico-sm" />
              <span>Return to Desk</span>
            </Link>
          </div>
        </aside>

        <main className="auth-page-card-wrap">{children}</main>

        <footer className="auth-page-footer-mobile">
          <Link href="/" className="auth-page-footer-link">
            <ArrowLeftIcon className="btn-svg-ico btn-ico-sm" />
            <span>Return to Desk</span>
          </Link>
        </footer>
      </div>
    </div>
  );
}
