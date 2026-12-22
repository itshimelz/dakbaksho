import type { Metadata } from 'next';
import Link from 'next/link';
import { POSTAL_EMAIL_DOMAIN, PROVISIONAL_HOLD_DAYS } from '@/lib/postal/handles';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'How Dakbaksho handles correspondence, end-to-end encryption, guest sessions, and your personal data.',
  alternates: {
    canonical: '/privacy',
  },
  openGraph: {
    title: 'Privacy Policy — Dakbaksho',
    description:
      'How Dakbaksho handles correspondence, end-to-end encryption, guest sessions, and your personal data.',
    url: '/privacy',
  },
};

export default function PrivacyPolicyPage() {
  return (
    <div className="desk-page-shell legal-page-shell">
      <header className="legal-top-bar">
        <Link href="/" className="icon-btn">
          ← Return to Writing Desk
        </Link>
        <nav className="legal-top-links" aria-label="Informational pages">
          <Link href="/about" className="legal-nav-link">
            About
          </Link>
          <Link href="/privacy" className="legal-nav-link active" aria-current="page">
            Privacy Policy
          </Link>
        </nav>
      </header>

      <main className="legal-folio-card">
        <div className="legal-folio-inner">
          <div className="legal-kicker">CORRESPONDENCE CHARTER · EFFECTIVE DECEMBER 2026</div>
          <h1 className="legal-title">Privacy Policy</h1>
          <p className="legal-lead">
            Letters are personal. This policy explains plainly what information Dakbaksho
            stores to deliver your correspondence, how end-to-end encryption protects sealed letters,
            and the controls you have over your mailbox.
          </p>

          <section className="legal-section">
            <h2>1. Information We Store</h2>
            <ul className="legal-list">
              <li>
                <strong>Account &amp; Postal Identity</strong> — Your display name, sign-in email
                address (plus a keyed HMAC lookup hash for account routing), home post office city,
                canonical PO Box code, and any permanent <code>@{POSTAL_EMAIL_DOMAIN}</code> handle
                you choose to lock.
              </li>
              <li>
                <strong>Correspondence Metadata &amp; Content</strong> — Sender and recipient
                addresses, origin/destination cities, carrier route, arrival timestamps, stationery
                styling, and letter text (or encrypted ciphertext when E2EE is enabled).
              </li>
              <li>
                <strong>Mailbox Preferences &amp; Contacts</strong> — Receiving rules, blocked
                senders, Contacts, and stationery defaults.
              </li>
            </ul>
          </section>

          <section className="legal-section">
            <h2>2. End-to-End Encryption (E2EE)</h2>
            <p>
              When both correspondents set up the PO Box Encryption Vault in Settings, letter
              salutations, bodies, and closings are encrypted locally in your browser using AES-GCM
              with per-letter keys wrapped via RSA-OAEP. Your private key is encrypted with your
              vault passphrase before backup; the server never receives your passphrase and cannot
              decrypt E2EE letter contents.
            </p>
          </section>

          <section className="legal-section">
            <h2>3. Guest First-Send, Anonymous Mail &amp; Anti-Abuse</h2>
            <ul className="legal-list">
              <li>
                <strong>Provisional Guest Handles</strong> — First-time visitors who send a letter
                with a provisional <code>@{POSTAL_EMAIL_DOMAIN}</code> handle receive a signed,{' '}
                <code>HttpOnly</code> cookie holding that address for {PROVISIONAL_HOLD_DAYS} days.
                If not upgraded to a registered account before expiry, the hold is automatically
                released.
              </li>
              <li>
                <strong>Rate Limiting &amp; Human Verification</strong> — To prevent spam and handle
                squatting, anonymous and guest dispatches use keyed HMAC hashes of IP and browser
                user-agent strings (never exposed to recipients or other users) alongside optional
                Cloudflare Turnstile human verification.
              </li>
            </ul>
          </section>

          <section className="legal-section">
            <h2>4. Receiving Controls, Held Mail &amp; Recall</h2>
            <p>
              You control who can reach your mailbox in Settings (<code>Everyone</code>,{' '}
              <code>Registered only</code>, <code>Contacts only</code>, or <code>Paused</code>).
              Letters from blocked senders or disallowed categories are silently placed in Held mail
              so you can inspect, accept, or permanently discard them without tipping off abusers.
              Newly posted letters may be recalled within 5 minutes while queued.
            </p>
          </section>

          <section className="legal-section">
            <h2>5. Cookies, Local Storage &amp; No Ad Tracking</h2>
            <p>
              We use strictly necessary cookies for authentication sessions and guest handle holds,
              local browser storage for unsent drafts and display preferences (such as Gaslamp Night
              Mode), and a service worker cache for faster mobile loading. We do not sell your data
              or run third-party advertising trackers.
            </p>
          </section>

          <section className="legal-section">
            <h2>6. Retention, Export &amp; Your Choices</h2>
            <p>
              You can export your letters as JSON at any time from{' '}
              <strong>Settings → Account</strong>. Mail can only be sent to existing PO Boxes and{' '}
              <code>@{POSTAL_EMAIL_DOMAIN}</code> handles; provisional guest handles expire after{' '}
              {PROVISIONAL_HOLD_DAYS} days if not linked to an account. To request full account
              deletion or raise a privacy inquiry, contact the postmaster at{' '}
              <code>privacy@{POSTAL_EMAIL_DOMAIN}</code>.
            </p>
          </section>

          <footer className="legal-footer">
            <Link href="/" className="icon-btn btn-crimson">
              Open the Writing Desk
            </Link>
            <Link href="/about" className="icon-btn">
              About Dakbaksho →
            </Link>
          </footer>
        </div>
      </main>
    </div>
  );
}
