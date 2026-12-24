import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowLeftIcon,
  AtlasIcon,
  LetterboxIcon,
  ShieldLockIcon,
} from '@/components/icons/PostalIcons';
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
                  src="/assets/images/brass-posthorn-crest.webp"
                  alt="Dakbaksho crest"
                  width={56}
                  height={56}
                  className="auth-brand-crest-img"
                  decoding="async"
                />
              </span>
              <span className="auth-brand-wordmark">
                <span className="auth-page-eyebrow">1886 Postal Registry</span>
                <h1 className="auth-page-title">DAKBAKSHO</h1>
              </span>
            </Link>
            <p className="auth-page-subtitle">
              One permanent PO Box synced across mobile, web app, and desktop.
            </p>
          </div>

          <ul className="auth-brand-highlights" aria-label="Registry highlights">
            <li className="auth-highlight-item">
              <span className="auth-highlight-icon" aria-hidden="true">
                <LetterboxIcon className="btn-svg-ico" />
              </span>
              <div className="auth-highlight-copy">
                <strong>Permanent PO Box</strong>
                <span>Keep your correspondence, keepsakes, and contacts together.</span>
              </div>
            </li>
            <li className="auth-highlight-item">
              <span className="auth-highlight-icon" aria-hidden="true">
                <ShieldLockIcon className="btn-svg-ico" />
              </span>
              <div className="auth-highlight-copy">
                <strong>Private by Default</strong>
                <span>HttpOnly encrypted sessions and optional end-to-end sealed mail.</span>
              </div>
            </li>
            <li className="auth-highlight-item">
              <span className="auth-highlight-icon" aria-hidden="true">
                <AtlasIcon className="btn-svg-ico" />
              </span>
              <div className="auth-highlight-copy">
                <strong>Real-Time Postal Transit</strong>
                <span>Follow sealed letters across historic routes at unhurried pace.</span>
              </div>
            </li>
          </ul>

          <div className="auth-brand-footer-desktop">
            <Link href="/" className="auth-page-footer-link">
              <ArrowLeftIcon className="btn-svg-ico btn-ico-sm" />
              <span>Writing Desk (Guest)</span>
            </Link>
            <span className="auth-page-security-note">
              <ShieldLockIcon className="btn-svg-ico btn-ico-sm" />
              <span>HttpOnly encrypted session · Zero token storage</span>
            </span>
          </div>
        </aside>

        <main className="auth-page-card-wrap">{children}</main>

        <footer className="auth-page-footer-mobile">
          <Link href="/" className="auth-page-footer-link">
            <ArrowLeftIcon className="btn-svg-ico btn-ico-sm" />
            <span>Writing Desk (Guest)</span>
          </Link>
          <span className="auth-page-security-note">
            <ShieldLockIcon className="btn-svg-ico btn-ico-sm" />
            <span>HttpOnly encrypted session</span>
          </span>
        </footer>
      </div>
    </div>
  );
}
