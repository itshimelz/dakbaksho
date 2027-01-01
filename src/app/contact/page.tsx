import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactDirectory, type ContactChannel } from '@/components/legal/ContactDirectory';
import { LegalFolioShell } from '@/components/legal/LegalFolioShell';
import { SOCIAL_LINKS } from '@/lib/constants/social';
import { POSTAL_EMAIL_DOMAIN } from '@/lib/postal/handles';
import { DEFAULT_OG_IMAGE_URL, buildDefaultOgImage } from '@/lib/seo/og';

export const metadata: Metadata = {
  title: 'Contact',
  description:
    'Reach the Dakbaksho desk for support, feedback, press inquiries, abuse reports, or privacy and account deletion requests.',
  alternates: {
    canonical: '/contact',
  },
  openGraph: {
    siteName: 'Dakbaksho',
    locale: 'en_US',
    type: 'website',
    title: 'Contact — Dakbaksho',
    description:
      'Reach the Dakbaksho desk for support, feedback, press inquiries, abuse reports, or privacy and account deletion requests.',
    url: '/contact',
    images: [buildDefaultOgImage('Contact — Dakbaksho')],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Contact — Dakbaksho',
    description:
      'Reach the Dakbaksho desk for support, feedback, press inquiries, abuse reports, or privacy and account deletion requests.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

const CHANNELS: readonly ContactChannel[] = [
  {
    id: 'general',
    kicker: 'Desk 01 · Support & Press',
    title: 'General Correspondence',
    email: `hello@${POSTAL_EMAIL_DOMAIN}`,
    description:
      'Product feedback, delivery bugs, handle questions, press notes, partnerships, and reporting abusive mail.',
    subjectHint: 'Dakbaksho Inquiry',
  },
  {
    id: 'privacy',
    kicker: 'Desk 02 · Data & Accounts',
    title: 'Privacy & Data Requests',
    email: `privacy@${POSTAL_EMAIL_DOMAIN}`,
    description:
      'Account deletion, data export questions, security disclosures, and privacy inquiries under our Privacy Policy.',
    subjectHint: 'Dakbaksho Privacy Request',
  },
];

export default function ContactPage() {
  return (
    <LegalFolioShell
      currentPage="contact"
      eyebrow="Postmaster Desk · 04"
      title="Contact Dakbaksho"
      meta="Direct email · Response target: 2–3 business days"
      lead="No ticket portals or chatbots. Write straight to the desk that matches your note, and include the context below so we can reply in one turn."
    >
      <section className="legal-section" aria-labelledby="contact-channels-heading">
        <h2 id="contact-channels-heading">Direct Desks</h2>
        <ContactDirectory channels={CHANNELS} />
      </section>

      <section className="legal-section" aria-labelledby="contact-include-heading">
        <h2 id="contact-include-heading">What to Include</h2>
        <table className="legal-facts-table">
          <tbody>
            <tr>
              <th scope="row">Bug reports</th>
              <td>
                Device and browser (or Android app version), the page URL, and what happened right
                before the issue appeared.
              </td>
            </tr>
            <tr>
              <th scope="row">Abuse or spam</th>
              <td>
                The sender&apos;s PO Box code or sealed link URL. Never forward sensitive personal
                passwords or vault passphrases.
              </td>
            </tr>
            <tr>
              <th scope="row">Account deletion</th>
              <td>
                Write from the email address linked to your Dakbaksho account and include your
                PO Box code so we can verify ownership quickly.
              </td>
            </tr>
            <tr>
              <th scope="row">Security reports</th>
              <td>
                Use <code>privacy@{POSTAL_EMAIL_DOMAIN}</code> with the subject{' '}
                <code>Security Report</code> and share reproduction steps privately before public
                disclosure.
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="legal-section" aria-labelledby="contact-social-heading">
        <h2 id="contact-social-heading">Public Channels</h2>
        <div className="legal-social-grid">
          {SOCIAL_LINKS.map((social) => (
            <a
              key={social.id}
              href={social.href}
              target="_blank"
              rel="noopener noreferrer"
              className="legal-shortcut-card legal-social-card"
            >
              <span className="legal-shortcut-title">
                <span className="legal-social-card-head">
                  {social.id === 'x' ? (
                    <svg className="legal-social-ico" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path d="M14.95 2.5h2.53l-5.53 6.32L18.45 17.5h-5.09l-3.99-5.22-4.56 5.22H2.28l5.91-6.76L1.95 2.5h5.22l3.61 4.77 4.17-4.77Zm-.89 13.48h1.4L6.39 3.94H4.89l9.17 12.04Z" />
                    </svg>
                  ) : (
                    <svg className="legal-social-ico" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path d="M11.15 17.5v-6.83h2.3l.34-2.66h-2.64V6.31c0-.77.21-1.3 1.32-1.3h1.41V2.62a19 19 0 0 0-2.06-.1c-2.04 0-3.43 1.24-3.43 3.53v1.96H6.09v2.66h2.3v6.83h2.76Z" />
                    </svg>
                  )}
                  <span>{social.label}</span>
                </span>
                <span aria-hidden="true">↗</span>
              </span>
              <span className="legal-social-handle">{social.handle}</span>
              <span className="legal-shortcut-desc">{social.description}</span>
            </a>
          ))}
        </div>
      </section>

      <section className="legal-section" aria-labelledby="contact-self-service-heading">
        <h2 id="contact-self-service-heading">Quick Self-Service</h2>
        <div className="legal-shortcuts-grid">
          <Link href="/settings" className="legal-shortcut-card">
            <span className="legal-shortcut-title">
              <span>Account &amp; Export</span>
              <span aria-hidden="true">→</span>
            </span>
            <span className="legal-shortcut-desc">
              Download your letters as JSON, review active sessions, or update receiving rules.
            </span>
          </Link>
          <Link href="/profile/shared" className="legal-shortcut-card">
            <span className="legal-shortcut-title">
              <span>Sealed Links</span>
              <span aria-hidden="true">→</span>
            </span>
            <span className="legal-shortcut-desc">
              Resume a paused link, inspect open activity, or revoke any link immediately.
            </span>
          </Link>
          <Link href="/privacy" className="legal-shortcut-card">
            <span className="legal-shortcut-title">
              <span>Privacy Policy</span>
              <span aria-hidden="true">→</span>
            </span>
            <span className="legal-shortcut-desc">
              Check what data Dakbaksho stores, how E2EE works, and retention details.
            </span>
          </Link>
        </div>
      </section>
    </LegalFolioShell>
  );
}
