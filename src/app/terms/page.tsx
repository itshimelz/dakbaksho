import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalFolioShell, type LegalTocItem } from '@/components/legal/LegalFolioShell';
import { POSTAL_EMAIL_DOMAIN, PROVISIONAL_HOLD_DAYS } from '@/lib/postal/handles';
import {
  SHARED_LINK_DAILY_LIMIT,
  SHARED_LINK_MONTHLY_LIMIT,
} from '@/lib/postal/shared-link-types';
import { DEFAULT_OG_IMAGE_URL, buildDefaultOgImage } from '@/lib/seo/og';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'Terms governing accounts, postal handles, sealed share links, acceptable correspondence, encryption responsibility, and service limits on Dakbaksho.',
  alternates: {
    canonical: '/terms',
  },
  openGraph: {
    siteName: 'Dakbaksho',
    locale: 'en_US',
    type: 'website',
    title: 'Terms of Service — Dakbaksho',
    description:
      'Terms governing accounts, postal handles, sealed share links, acceptable correspondence, encryption responsibility, and service limits on Dakbaksho.',
    url: '/terms',
    images: [buildDefaultOgImage('Terms of Service — Dakbaksho')],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Terms of Service — Dakbaksho',
    description:
      'Terms governing accounts, postal handles, sealed share links, acceptable correspondence, encryption responsibility, and service limits on Dakbaksho.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

const TOC: readonly LegalTocItem[] = [
  { id: 'acceptance', label: 'Acceptance & eligibility' },
  { id: 'accounts-handles', label: 'Accounts & handles' },
  { id: 'acceptable-use', label: 'Acceptable correspondence' },
  { id: 'sealed-links', label: 'Sealed link rules & quotas' },
  { id: 'encryption', label: 'Encryption responsibility' },
  { id: 'content', label: 'Your letters & rights' },
  { id: 'enforcement', label: 'Moderation & suspension' },
  { id: 'liability', label: 'Availability & liability' },
  { id: 'changes', label: 'Updates to these terms' },
];

export default function TermsPage() {
  return (
    <LegalFolioShell
      currentPage="terms"
      eyebrow="Postal Rules · 03"
      title="Terms of Service"
      meta="Effective December 31, 2026 · Governing use of Dakbaksho"
      lead="These terms define the ground rules for holding a PO Box, dispatching letters, and sharing one-to-one sealed links through Dakbaksho. Using the service means you agree to follow them."
      toc={TOC}
    >
      <section id="acceptance" className="legal-section">
        <h2>1. Acceptance &amp; Eligibility</h2>
        <p>
          You must be at least 13 years old (or the minimum age required to consent to online
          services in your country) to register an account or send correspondence. If you use
          Dakbaksho on behalf of an organization, you confirm you are authorized to bind that
          organization to these terms.
        </p>
      </section>

      <section id="accounts-handles" className="legal-section">
        <h2>2. Accounts &amp; Postal Handles</h2>
        <ul className="legal-list">
          <li>
            <strong>Accurate Sign-In</strong> — Keep your account credentials secure and notify
            us if you suspect unauthorized access. You are responsible for activity sent from
            your signed-in mailbox.
          </li>
          <li>
            <strong>Handle Allocation</strong> — Unique <code>@{POSTAL_EMAIL_DOMAIN}</code>{' '}
            handles and PO Box codes are issued first-come, first-served. Provisional guest
            handles stay reserved for {PROVISIONAL_HOLD_DAYS} days and automatically return to
            the pool if unclaimed.
          </li>
          <li>
            <strong>No Squatting or Impersonation</strong> — You may not reserve handles in bulk,
            sell them, or impersonate another person, brand, or public institution.
          </li>
        </ul>
      </section>

      <section id="acceptable-use" className="legal-section">
        <h2>3. Acceptable Correspondence</h2>
        <p>
          Dakbaksho is built for deliberate, respectful mail. You agree not to use the desk,
          transit routes, or shareable links to:
        </p>
        <ul className="legal-list">
          <li>
            Send harassment, threats, hate speech, sexual exploitation, self-harm encouragement,
            or content unlawful in your jurisdiction or the recipient&apos;s.
          </li>
          <li>
            Distribute spam, phishing lures, malware, deceptive links, or automated bulk mail.
          </li>
          <li>
            Probe, scrape, bypass rate limits, circumvent human verification, or disrupt delivery
            queues and infrastructure.
          </li>
        </ul>
      </section>

      <section id="sealed-links" className="legal-section">
        <h2>4. Sealed Link Rules &amp; Quotas</h2>
        <table className="legal-facts-table">
          <tbody>
            <tr>
              <th scope="row">Daily allowance</th>
              <td>
                Up to <code>{SHARED_LINK_DAILY_LIMIT}</code> sealed share links per UTC day per
                standard account.
              </td>
            </tr>
            <tr>
              <th scope="row">Monthly allowance</th>
              <td>
                Up to <code>{SHARED_LINK_MONTHLY_LIMIT}</code> sealed share links per UTC
                calendar month, resetting at <code>00:00 UTC</code>.
              </td>
            </tr>
            <tr>
              <th scope="row">Public vs. 1-to-1</th>
              <td>
                Default links lock to a single recipient who may reply. Public links let anyone
                with the URL read the letter with replies disabled.
              </td>
            </tr>
            <tr>
              <th scope="row">Traffic protection</th>
              <td>
                Links experiencing unusual request spikes may be automatically paused until the
                sender resumes or revokes them.
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section id="encryption" className="legal-section">
        <h2>5. Encryption Passphrase Responsibility</h2>
        <div className="legal-callout">
          <span className="legal-callout-label">Important</span>
          <p>
            If you enable the optional PO Box Encryption Vault, we do not store your plaintext
            passphrase or unencrypted private key. Losing both your passphrase and your recovery
            key means Vault-encrypted letters cannot be decrypted or restored by Dakbaksho.
          </p>
        </div>
      </section>

      <section id="content" className="legal-section">
        <h2>6. Your Letters &amp; Platform Rights</h2>
        <p>
          You keep ownership of the original words you write. To operate the service, you grant
          Dakbaksho a limited, non-exclusive license to store, encrypt (when applicable), format,
          route, and display your letters solely to deliver them to your intended recipients and
          run backups or abuse checks.
        </p>
        <p>
          The Dakbaksho name, visual design, archival templates, stamps, artwork, and software
          remain the intellectual property of Dakbaksho and may not be copied or redistributed
          without permission.
        </p>
      </section>

      <section id="enforcement" className="legal-section">
        <h2>7. Moderation, Suspension &amp; Termination</h2>
        <p>
          Mail flagged by automated safety checks may be held in quarantine, and abusive sealed
          links may be frozen or revoked. We may suspend or terminate accounts that violate these
          terms, evade rate limits, or threaten platform integrity. You may stop using Dakbaksho
          at any time and request account deletion through{' '}
          <Link href="/contact" className="legal-inline-link">
            Contact
          </Link>
          .
        </p>
      </section>

      <section id="liability" className="legal-section">
        <h2>8. Service Availability &amp; Disclaimer</h2>
        <p>
          Dakbaksho is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without
          warranties of uninterrupted delivery, fitness for a particular purpose, or permanent
          archival storage. Simulated historical transit times are an editorial feature and should
          not be relied upon for emergency or time-critical communications. To the fullest extent
          permitted by law, Dakbaksho is not liable for indirect, incidental, or consequential
          damages arising from your use of the service.
        </p>
      </section>

      <section id="changes" className="legal-section">
        <h2>9. Updates to These Terms</h2>
        <p>
          We may revise these terms as new features launch or legal requirements change. The
          effective date at the top of this page reflects the latest version. Continuing to use
          Dakbaksho after an update takes effect constitutes acceptance of the revised terms.
        </p>
        <p className="legal-crosslink-note">
          Looking for how personal data and cookies are handled? Read the{' '}
          <Link href="/privacy" className="legal-inline-link">
            Privacy Policy
          </Link>
          . Questions about these terms belong on the{' '}
          <Link href="/contact" className="legal-inline-link">
            Contact page
          </Link>
          .
        </p>
      </section>
    </LegalFolioShell>
  );
}
