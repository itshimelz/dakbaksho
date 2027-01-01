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
  title: 'Privacy Policy',
  description:
    'How Dakbaksho handles correspondence, end-to-end encryption, sealed share links, guest sessions, and your personal data.',
  alternates: {
    canonical: '/privacy',
  },
  openGraph: {
    siteName: 'Dakbaksho',
    locale: 'en_US',
    type: 'website',
    title: 'Privacy Policy — Dakbaksho',
    description:
      'How Dakbaksho handles correspondence, end-to-end encryption, sealed share links, guest sessions, and your personal data.',
    url: '/privacy',
    images: [buildDefaultOgImage('Privacy Policy — Dakbaksho')],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Privacy Policy — Dakbaksho',
    description:
      'How Dakbaksho handles correspondence, end-to-end encryption, sealed share links, guest sessions, and your personal data.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

const TOC: readonly LegalTocItem[] = [
  { id: 'stored', label: 'Information we store' },
  { id: 'e2ee', label: 'End-to-end encryption' },
  { id: 'sealed-insights', label: 'Sealed link insights' },
  { id: 'guest-abuse', label: 'Guest & anti-abuse' },
  { id: 'controls', label: 'Receiving controls' },
  { id: 'cookies', label: 'Cookies & storage' },
  { id: 'retention', label: 'Retention & export' },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalFolioShell
      currentPage="privacy"
      eyebrow="Privacy Charter · 02"
      title="Privacy Policy"
      meta="Effective December 31, 2026 · Correspondence data practices"
      lead="Letters are personal. This policy explains plainly what data Dakbaksho stores to deliver correspondence, how end-to-end encryption protects sealed mail, and the controls you hold over your mailbox."
      toc={TOC}
    >
      <section id="stored" className="legal-section">
        <h2>1. Information We Store</h2>
        <ul className="legal-list">
          <li>
            <strong>Account &amp; Postal Identity</strong> — Your display name, sign-in email
            address (plus a keyed HMAC lookup hash for routing), home post office city, canonical
            PO Box code, and any permanent <code>@{POSTAL_EMAIL_DOMAIN}</code> handle you lock.
          </li>
          <li>
            <strong>Correspondence Metadata &amp; Content</strong> — Sender and recipient
            addresses, origin and destination cities, carrier route, arrival timestamps,
            stationery styling, and letter text (or ciphertext when E2EE is enabled).
          </li>
          <li>
            <strong>Mailbox Preferences &amp; Contacts</strong> — Receiving rules, blocked
            senders, Contacts, and stationery defaults.
          </li>
        </ul>
      </section>

      <section id="e2ee" className="legal-section">
        <h2>2. End-to-End Encryption (E2EE)</h2>
        <p>
          When both correspondents set up the PO Box Encryption Vault in Settings, letter
          salutations, bodies, and closings are encrypted locally in your browser using AES-GCM
          with per-letter keys wrapped via RSA-OAEP. Your private key is encrypted with your
          vault passphrase before backup; the server never receives your passphrase and cannot
          decrypt E2EE letter contents.
        </p>
      </section>

      <section id="sealed-insights" className="legal-section">
        <h2>3. Sealed Share Links &amp; Open Insights</h2>
        <p>
          Signed-in users can create personal one-to-one Sealed Share Links (within the{' '}
          <code>{SHARED_LINK_DAILY_LIMIT}/day</code> and{' '}
          <code>{SHARED_LINK_MONTHLY_LIMIT}/month</code> allowances described in the{' '}
          <Link href="/terms" className="legal-inline-link">
            Terms
          </Link>
          ). Unlike Vault-encrypted mail, shareable links are{' '}
          <strong>not end-to-end encrypted</strong> because the recipient opens them outside an
          authenticated mailbox.
        </p>
        <ul className="legal-list">
          <li>
            <strong>Access Modes</strong> — Default 1-to-1 links bind to the recipient&apos;s
            browser via a signed <code>HttpOnly</code> claim cookie after opening. Optional Public
            links allow anyone with the URL to open the letter (with replies disabled). Senders
            may hold a seal until an unlock time or revoke either mode at any moment.
          </li>
          <li>
            <strong>Open Insights</strong> — On open, Dakbaksho logs the timestamp, a keyed HMAC
            visitor hash (never the raw IP address), coarse device type (<code>mobile</code>,{' '}
            <code>tablet</code>, <code>desktop</code>, or <code>unknown</code>), and approximate
            country or city from trusted proxy headers.
          </li>
        </ul>
      </section>

      <section id="guest-abuse" className="legal-section">
        <h2>4. Guest First-Send &amp; Anti-Abuse</h2>
        <ul className="legal-list">
          <li>
            <strong>Provisional Guest Handles</strong> — First-time visitors who send a letter
            with a provisional <code>@{POSTAL_EMAIL_DOMAIN}</code> handle receive a signed,{' '}
            <code>HttpOnly</code> cookie holding that address for {PROVISIONAL_HOLD_DAYS} days.
          </li>
          <li>
            <strong>Rate Limiting &amp; Verification</strong> — Dispatches and link opens use
            keyed HMAC hashes of IP and browser user-agent strings (never exposed to other users)
            alongside optional Cloudflare Turnstile verification.
          </li>
        </ul>
      </section>

      <section id="controls" className="legal-section">
        <h2>5. Receiving Controls, Held Mail &amp; Recall</h2>
        <p>
          Control who can reach your mailbox in Settings (<code>Everyone</code>,{' '}
          <code>Registered only</code>, <code>Contacts only</code>, or <code>Paused</code>).
          Letters from blocked senders or disallowed categories are silently placed in Held mail
          so you can review or discard them privately. Newly posted letters may be recalled
          within 5 minutes while queued.
        </p>
      </section>

      <section id="cookies" className="legal-section">
        <h2>6. Cookies, Local Storage &amp; No Ad Tracking</h2>
        <p>
          We use strictly necessary cookies for authentication sessions, guest handle holds, and
          sealed-link claims; local browser storage for unsent drafts and display preferences
          (such as Gaslamp Night Mode); and a service worker cache for faster mobile loading. We
          do not sell your data or run third-party advertising trackers.
        </p>
      </section>

      <section id="retention" className="legal-section">
        <h2>7. Retention, Export &amp; Your Choices</h2>
        <p>
          Export your letters as JSON anytime from <strong>Settings → Account</strong>.
          Provisional guest handles expire automatically after {PROVISIONAL_HOLD_DAYS} days if
          unclaimed. For account deletion or data requests, visit the{' '}
          <Link href="/contact" className="legal-inline-link">
            Contact page
          </Link>{' '}
          and write to the Privacy desk.
        </p>
      </section>
    </LegalFolioShell>
  );
}
