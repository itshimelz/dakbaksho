import Link from 'next/link';
import type { ReactNode } from 'react';
import { SOCIAL_LINKS } from '@/lib/constants/social';
import '@/app/styles/legal-folio.css';

export type LegalPageKey = 'about' | 'privacy' | 'terms' | 'contact';

export interface LegalTocItem {
  id: string;
  label: string;
}

interface LegalFolioShellProps {
  currentPage: LegalPageKey;
  eyebrow: string;
  title: string;
  meta: string;
  lead: string;
  toc?: readonly LegalTocItem[];
  children: ReactNode;
}

const INFO_PAGES: ReadonlyArray<{ key: LegalPageKey; href: string; label: string }> = [
  { key: 'about', href: '/about', label: 'About' },
  { key: 'privacy', href: '/privacy', label: 'Privacy' },
  { key: 'terms', href: '/terms', label: 'Terms' },
  { key: 'contact', href: '/contact', label: 'Contact' },
];

export function LegalFolioShell({
  currentPage,
  eyebrow,
  title,
  meta,
  lead,
  toc,
  children,
}: LegalFolioShellProps) {
  const hasToc = Boolean(toc && toc.length > 0);
  const siblings = INFO_PAGES.filter((page) => page.key !== currentPage);

  return (
    <div className="desk-page-shell legal-page-shell">
      <a href="#legal-main" className="legal-skip-link">
        Skip to content
      </a>

      <div className="legal-folio-card">
        <header className="legal-folio-topbar">
          <Link href="/" className="legal-back-link">
            <span aria-hidden="true">←</span>
            <span>Writing Desk</span>
          </Link>
          <nav className="legal-top-links" aria-label="Information pages">
            {INFO_PAGES.map((page) => {
              const isActive = currentPage === page.key;
              return (
                <Link
                  key={page.key}
                  href={page.href}
                  className={`legal-nav-link${isActive ? ' active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {page.label}
                </Link>
              );
            })}
          </nav>
        </header>

        <main id="legal-main" className="legal-folio-inner" tabIndex={-1}>
          <div className="legal-header-block">
            <p className="legal-eyebrow">{eyebrow}</p>
            <h1 className="legal-title">{title}</h1>
            <p className="legal-meta">{meta}</p>
            <p className="legal-lead">{lead}</p>
          </div>

          <div className={`legal-body-grid${hasToc ? ' has-toc' : ''}`}>
            {hasToc && toc ? (
              <nav className="legal-toc" aria-label="On this page">
                <p className="legal-toc-title">On this page</p>
                <ol className="legal-toc-list">
                  {toc.map((item, idx) => (
                    <li key={item.id}>
                      <a href={`#${item.id}`} className="legal-toc-link">
                        <span className="legal-toc-num" aria-hidden="true">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span>{item.label}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            ) : null}

            <div className="legal-prose">{children}</div>
          </div>

          <footer className="legal-footer">
            <Link href="/" className="icon-btn btn-crimson legal-footer-primary">
              Open the Writing Desk
            </Link>
            <nav className="legal-footer-siblings" aria-label="Related pages">
              {siblings.map((page) => (
                <Link key={page.key} href={page.href} className="legal-footer-secondary">
                  {page.label}
                </Link>
              ))}
              <span className="legal-footer-sep" aria-hidden="true" />
              {SOCIAL_LINKS.map((social) => (
                <a
                  key={social.id}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="legal-footer-social"
                  aria-label={`Dakbaksho on ${social.label}`}
                  title={`${social.label} (${social.handle})`}
                >
                  {social.id === 'x' ? (
                    <svg className="legal-social-ico" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path d="M14.95 2.5h2.53l-5.53 6.32L18.45 17.5h-5.09l-3.99-5.22-4.56 5.22H2.28l5.91-6.76L1.95 2.5h5.22l3.61 4.77 4.17-4.77Zm-.89 13.48h1.4L6.39 3.94H4.89l9.17 12.04Z" />
                    </svg>
                  ) : (
                    <svg className="legal-social-ico" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path d="M11.15 17.5v-6.83h2.3l.34-2.66h-2.64V6.31c0-.77.21-1.3 1.32-1.3h1.41V2.62a19 19 0 0 0-2.06-.1c-2.04 0-3.43 1.24-3.43 3.53v1.96H6.09v2.66h2.3v6.83h2.76Z" />
                    </svg>
                  )}
                </a>
              ))}
            </nav>
          </footer>
        </main>
      </div>
    </div>
  );
}
