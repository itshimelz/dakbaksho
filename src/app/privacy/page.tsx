import type { Metadata } from 'next';
import {
  LegalFolioShell,
  getDefaultLegalContacts,
} from '@/components/legal/LegalFolioShell';
import { POSTAL_EMAIL_DOMAIN, PROVISIONAL_HOLD_DAYS } from '@/lib/postal/handles';
import {
  SHARED_LINK_DAILY_LIMIT,
  SHARED_LINK_MONTHLY_LIMIT,
} from '@/lib/postal/shared-link-types';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'How Dakbaksho handles correspondence, end-to-end encryption, sealed share links, guest sessions, and your personal data.',
  alternates: {
    canonical: '/privacy',
  },
  openGraph: {
    title: 'Privacy Policy — Dakbaksho',
    description:
      'How Dakbaksho handles correspondence, end-to-end encryption, sealed share links, guest sessions, and your personal data.',
    url: '/privacy',
  },
};

export default function PrivacyPolicyPage() {
  const privacyEmail = `privacy@${POSTAL_EMAIL_DOMAIN}`;

  return (
    <LegalFolioShell
      currentPage="privacy"
      title="Privacy Policy"
      meta="Correspondence Charter · Effective December 2026"
      lead="Letters are personal. This policy explains plainly what information Dakbaksho stores to deliver your correspondence, how end-to-end encryption protects sealed letters, and the controls you have over your mailbox."
      contacts={getDefaultLegalContacts('privacy')}
      footerSecondaryHref="/about"
      footerSecondaryLabel="About Dakbaksho →"
    >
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
            addresses, origin and destination cities, carrier route, arrival timestamps,
            stationery styling, and letter text (or encrypted ciphertext when E2EE is enabled).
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
        <h2>3. Sealed Share Links &amp; Open Insights</h2>
        <p>
          Signed-in users can create personal one-to-one Sealed Share Links (up to{' '}
          <code>{SHARED_LINK_DAILY_LIMIT}/day</code> and{' '}
          <code>{SHARED_LINK_MONTHLY_LIMIT}/month</code>, resetting at <code>00:00 UTC</code>,
          with admin on-demand quota resets logged when applied). Unlike Vault-encrypted mail,
          shareable links are <strong>not end-to-end encrypted</strong> because the recipient opens
          them outside an authenticated mailbox.
        </p>
        <ul className="legal-list">
          <li>
            <strong>Single-Recipient Protection</strong> — Once broken, a sealed link binds to
            the recipient&apos;s browser via a signed <code>HttpOnly</code> claim cookie. Senders
            may hold a seal until a future unlock time or revoke it at any moment, and links
            automatically pause if unusual traffic spikes occur.
          </li>
          <li>
            <strong>Open Insights</strong> — When a link is opened, Dakbaksho records the
            timestamp, a keyed HMAC visitor hash (never the raw IP address), coarse device type
            (<code>mobile</code>, <code>tablet</code>, <code>desktop</code>, or{' '}
            <code>unknown</code>), and approximate country or city from trusted network proxy
            headers so the sender can track delivery inside their account.
          </li>
        </ul>
      </section>

      <section className="legal-section">
        <h2>4. Guest First-Send, Anonymous Mail &amp; Anti-Abuse</h2>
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
            squatting, dispatches and link opens use keyed HMAC hashes of IP and browser
            user-agent strings (never exposed to recipients or other users) alongside optional
            Cloudflare Turnstile human verification.
          </li>
        </ul>
      </section>

      <section className="legal-section">
        <h2>5. Receiving Controls, Held Mail &amp; Recall</h2>
        <p>
          You control who can reach your mailbox in Settings (<code>Everyone</code>,{' '}
          <code>Registered only</code>, <code>Contacts only</code>, or <code>Paused</code>).
          Letters from blocked senders or disallowed categories are silently placed in Held mail
          so you can inspect, accept, or permanently discard them without tipping off abusers.
          Newly posted letters may be recalled within 5 minutes while queued.
        </p>
      </section>

      <section className="legal-section">
        <h2>6. Cookies, Local Storage &amp; No Ad Tracking</h2>
        <p>
          We use strictly necessary cookies for authentication sessions, guest handle holds, and
          sealed-link claims; local browser storage for unsent drafts and display preferences
          (such as Gaslamp Night Mode); and a service worker cache for faster mobile loading. We
          do not sell your data or run third-party advertising trackers.
        </p>
      </section>

      <section className="legal-section">
        <h2>7. Retention, Export &amp; Your Choices</h2>
        <p>
          You can export your letters as JSON at any time from{' '}
          <strong>Settings → Account</strong>. Mail can only be sent to existing PO Boxes and{' '}
          <code>@{POSTAL_EMAIL_DOMAIN}</code> handles; provisional guest handles expire after{' '}
          {PROVISIONAL_HOLD_DAYS} days if not linked to an account. To request full account
          deletion or raise a privacy inquiry, write to{' '}
          <a href={`mailto:${privacyEmail}`} className="legal-inline-link">
            {privacyEmail}
          </a>
          .
        </p>
      </section>
    </LegalFolioShell>
  );
}
