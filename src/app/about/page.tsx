import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalFolioShell, type LegalTocItem } from '@/components/legal/LegalFolioShell';
import { POSTAL_EMAIL_DOMAIN } from '@/lib/postal/handles';
import { DEFAULT_OG_IMAGE_URL, buildDefaultOgImage } from '@/lib/seo/og';

export const metadata: Metadata = {
  title: 'About',
  description:
    'The story and craft behind Dakbaksho: slow correspondence, distance-calculated transit, wax seals, and encrypted letters.',
  alternates: {
    canonical: '/about',
  },
  openGraph: {
    siteName: 'Dakbaksho',
    locale: 'en_US',
    type: 'website',
    title: 'About — Dakbaksho',
    description:
      'The story and craft behind Dakbaksho: slow correspondence, distance-calculated transit, wax seals, and encrypted letters.',
    url: '/about',
    images: [buildDefaultOgImage('About — Dakbaksho')],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'About — Dakbaksho',
    description:
      'The story and craft behind Dakbaksho: slow correspondence, distance-calculated transit, wax seals, and encrypted letters.',
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

const TOC: readonly LegalTocItem[] = [
  { id: 'philosophy', label: 'Why slow mail' },
  { id: 'transit', label: '1886 transit modes' },
  { id: 'identity', label: 'Postal identity' },
  { id: 'craft', label: 'Craft & privacy' },
];

export default function AboutPage() {
  return (
    <LegalFolioShell
      currentPage="about"
      eyebrow="Charter · 01"
      title="About Dakbaksho"
      meta="General Post Office · Est. 1886"
      lead="A quiet antidote to instant messaging. Dakbaksho brings back the deliberation of ink, cotton stationery, wax seals, and real geographic distance—where every letter travels at the pace of the route between sender and recipient."
      toc={TOC}
    >
      <section id="philosophy" className="legal-section">
        <h2>Why Slow Correspondence?</h2>
        <p>
          Modern chat rewards speed over thought. When a message crosses the world in fifty
          milliseconds, it invites a five-word reply. By tying delivery time to real distance
          between 64 Bangladesh districts, upazila post offices, and 15 international postal hubs,
          Dakbaksho gives letters weight, anticipation, and room to breathe.
        </p>
      </section>

      <section id="transit" className="legal-section">
        <h2>Distance-Calculated 1886 Transit</h2>
        <p>
          Every dispatch calculates its route continuously from the great-circle distance between
          origin and destination post offices:
        </p>
        <div className="legal-transit-grid">
          <div className="legal-transit-card">
            <h3 className="legal-transit-mode">City Foot Post</h3>
            <span className="legal-transit-pace">Minutes to under an hour</span>
            <p>Same-city and nearby district deliveries carried across local post offices.</p>
          </div>
          <div className="legal-transit-card">
            <h3 className="legal-transit-mode">Horse Mail Coach</h3>
            <span className="legal-transit-pace">1 to 3 hours</span>
            <p>Inter-district dispatches traveling highway and river routes across Bangladesh.</p>
          </div>
          <div className="legal-transit-card">
            <h3 className="legal-transit-mode">Steam Railway Post</h3>
            <span className="legal-transit-pace">Several hours</span>
            <p>Longer domestic and regional overland correspondence across South Asia.</p>
          </div>
          <div className="legal-transit-card">
            <h3 className="legal-transit-mode">Ocean Mail Steamer</h3>
            <span className="legal-transit-pace">1 to 2 days</span>
            <p>Intercontinental mail bound for London, Paris, Tokyo, New York, or Sydney.</p>
          </div>
        </div>
      </section>

      <section id="identity" className="legal-section">
        <h2>Postal Identity &amp; Sealed Links</h2>
        <p>
          Each correspondent receives a canonical PO Box code (such as{' '}
          <code>BD-1000-8842A</code>) and may permanently claim a unique{' '}
          <code>@{POSTAL_EMAIL_DOMAIN}</code> address for in-app correspondence. First-time
          visitors can send a letter with a provisional handle before creating an account, then
          lock that handle permanently whenever ready.
        </p>
        <p>
          Signed-in correspondents can also craft one-to-one Sealed Share Links with an optional
          scheduled unlock time for sharing outside the mailbox, while replies travel back
          through the Writing Desk with real postal transit time.
        </p>
      </section>

      <section id="craft" className="legal-section">
        <h2>Craftsmanship &amp; Privacy by Design</h2>
        <p>
          Choose from six cotton paper stocks, four archival inks, twelve English and Bengali
          typefaces, hand-engraved stamps, and colored wax seals. Correspondents who enable the
          optional Encryption Vault protect letter bodies on-device before a single byte leaves
          their browser.
        </p>
        <p className="legal-crosslink-note">
          Explore our data commitments in the{' '}
          <Link href="/privacy" className="legal-inline-link">
            Privacy Policy
          </Link>
          , postal rules in the{' '}
          <Link href="/terms" className="legal-inline-link">
            Terms of Service
          </Link>
          , or write to us via{' '}
          <Link href="/contact" className="legal-inline-link">
            Contact
          </Link>
          .
        </p>
      </section>
    </LegalFolioShell>
  );
}
