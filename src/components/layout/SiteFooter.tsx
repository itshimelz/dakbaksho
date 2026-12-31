import Link from 'next/link';
import { SOCIAL_LINKS } from '@/lib/constants/social';

const FOOTER_LINKS: ReadonlyArray<{ href: string; label: string }> = [
  { href: '/about', label: 'About' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/contact', label: 'Contact' },
];

const FOOTER_YEAR = new Date().getUTCFullYear();

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <span className="site-footer-brand">© {FOOTER_YEAR} Dakbaksho</span>

        <nav className="site-footer-nav" aria-label="Footer navigation">
          {FOOTER_LINKS.map((item) => (
            <Link key={item.href} href={item.href} className="site-footer-link">
              {item.label}
            </Link>
          ))}

          <span className="site-footer-sep" aria-hidden="true" />

          {SOCIAL_LINKS.map((social) => (
            <a
              key={social.id}
              href={social.href}
              target="_blank"
              rel="noopener noreferrer"
              className="site-footer-social"
              aria-label={`Dakbaksho on ${social.label}`}
              title={`${social.label} (${social.handle})`}
            >
              {social.id === 'x' ? (
                <svg className="site-footer-ico" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <path d="M14.95 2.5h2.53l-5.53 6.32L18.45 17.5h-5.09l-3.99-5.22-4.56 5.22H2.28l5.91-6.76L1.95 2.5h5.22l3.61 4.77 4.17-4.77Zm-.89 13.48h1.4L6.39 3.94H4.89l9.17 12.04Z" />
                </svg>
              ) : (
                <svg className="site-footer-ico" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <path d="M11.15 17.5v-6.83h2.3l.34-2.66h-2.64V6.31c0-.77.21-1.3 1.32-1.3h1.41V2.62a19 19 0 0 0-2.06-.1c-2.04 0-3.43 1.24-3.43 3.53v1.96H6.09v2.66h2.3v6.83h2.76Z" />
                </svg>
              )}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}
