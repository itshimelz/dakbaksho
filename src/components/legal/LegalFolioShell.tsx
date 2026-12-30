import Link from 'next/link';
import type { ReactNode } from 'react';
import { POSTAL_EMAIL_DOMAIN } from '@/lib/postal/handles';

export interface LegalContactEntry {
  label: string;
  email: string;
  description: string;
}

interface LegalFolioShellProps {
  currentPage: 'about' | 'privacy';
  title: string;
  meta: string;
  lead: string;
  contacts: readonly LegalContactEntry[];
  footerSecondaryHref: string;
  footerSecondaryLabel: string;
  children: ReactNode;
}

export function getDefaultLegalContacts(primary: 'hello' | 'privacy'): LegalContactEntry[] {
  const hello: LegalContactEntry = {
    label: 'General Correspondence',
    email: `hello@${POSTAL_EMAIL_DOMAIN}`,
    description: 'Questions, feedback, press inquiries, and postal desk support.',
  };
  const privacy: LegalContactEntry = {
    label: 'Privacy & Data Requests',
    email: `privacy@${POSTAL_EMAIL_DOMAIN}`,
    description: 'Data exports, account deletion requests, and privacy inquiries.',
  };
  return primary === 'privacy' ? [privacy, hello] : [hello, privacy];
}

export function LegalFolioShell({
  currentPage,
  title,
  meta,
  lead,
  contacts,
  footerSecondaryHref,
  footerSecondaryLabel,
  children,
}: LegalFolioShellProps) {
  return (
    <div className="desk-page-shell legal-page-shell">
      <main className="legal-folio-card">
        <header className="legal-folio-topbar">
          <Link href="/" className="legal-back-link">
            <span aria-hidden="true">←</span>
            <span>Writing Desk</span>
          </Link>
          <nav className="legal-top-links" aria-label="Informational pages">
            <Link
              href="/about"
              className={`legal-nav-link${currentPage === 'about' ? ' active' : ''}`}
              aria-current={currentPage === 'about' ? 'page' : undefined}
            >
              About
            </Link>
            <Link
              href="/privacy"
              className={`legal-nav-link${currentPage === 'privacy' ? ' active' : ''}`}
              aria-current={currentPage === 'privacy' ? 'page' : undefined}
            >
              Privacy Policy
            </Link>
          </nav>
        </header>

        <div className="legal-folio-inner">
          <h1 className="legal-title">{title}</h1>
          <p className="legal-meta">{meta}</p>
          <p className="legal-lead">{lead}</p>

          {children}

          <section className="legal-contact-block" aria-labelledby="legal-contacts-heading">
            <h2 id="legal-contacts-heading" className="legal-contact-heading">
              Postmaster &amp; Contact
            </h2>
            <dl className="legal-contact-list">
              {contacts.map((entry) => (
                <div key={entry.email} className="legal-contact-row">
                  <dt className="legal-contact-label">{entry.label}</dt>
                  <dd className="legal-contact-detail">
                    <a href={`mailto:${entry.email}`} className="legal-contact-link">
                      {entry.email}
                    </a>
                    <span className="legal-contact-desc">{entry.description}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <footer className="legal-footer">
            <Link href="/" className="icon-btn btn-crimson legal-footer-primary">
              Open the Writing Desk
            </Link>
            <Link href={footerSecondaryHref} className="legal-footer-secondary">
              {footerSecondaryLabel}
            </Link>
          </footer>
        </div>
      </main>
    </div>
  );
}
