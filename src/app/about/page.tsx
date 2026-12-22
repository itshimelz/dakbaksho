import type { Metadata } from 'next';
import Link from 'next/link';
import { POSTAL_EMAIL_DOMAIN } from '@/lib/postal/handles';

export const metadata: Metadata = {
  title: 'About',
  description:
    'The story and craft behind Dakbaksho: slow correspondence, distance-calculated transit, wax seals, and encrypted letters.',
  alternates: {
    canonical: '/about',
  },
  openGraph: {
    title: 'About — Dakbaksho',
    description:
      'The story and craft behind Dakbaksho: slow correspondence, distance-calculated transit, wax seals, and encrypted letters.',
    url: '/about',
  },
};

export default function AboutPage() {
  return (
    <div className="desk-page-shell legal-page-shell">
      <header className="legal-top-bar">
        <Link href="/" className="icon-btn">
          ← Return to Writing Desk
        </Link>
        <nav className="legal-top-links" aria-label="Informational pages">
          <Link href="/about" className="legal-nav-link active" aria-current="page">
            About
          </Link>
          <Link href="/privacy" className="legal-nav-link">
            Privacy Policy
          </Link>
        </nav>
      </header>

      <main className="legal-folio-card">
        <div className="legal-folio-inner">
          <div className="legal-kicker">GENERAL POST OFFICE · EST. 1886</div>
          <h1 className="legal-title">About Dakbaksho</h1>
          <p className="legal-lead">
            A quiet antidote to instant messaging. Dakbaksho brings back the deliberation
            of ink, cotton stationery, wax seals, and real geographic distance—where every letter
            travels at the pace of the route between sender and recipient.
          </p>

          <section className="legal-section">
            <h2>Why Slow Correspondence?</h2>
            <p>
              Modern chat rewards speed over thought. When a message crosses the world in fifty
              milliseconds, it invites a five-word reply. By tying delivery time to real distance
              between 64 Bangladesh districts, upazila post offices, and 15 international postal hubs, Dakbaksho
              gives letters weight, anticipation, and room to breathe.
            </p>
          </section>

          <section className="legal-section">
            <h2>Distance-Calculated 1886 Transit</h2>
            <p>
              Every dispatch is calculated continuously from the great-circle distance between the
              origin and destination post offices:
            </p>
            <ul className="legal-list">
              <li>
                <strong>City Foot Post</strong> — Same-city and nearby district deliveries arriving
                within minutes to under an hour.
              </li>
              <li>
                <strong>Horse Mail Coach</strong> — Inter-district routes across Bangladesh, taking
                roughly one to three hours.
              </li>
              <li>
                <strong>Steam Railway Post</strong> — Longer domestic and regional overland routes
                across South Asia, taking several hours.
              </li>
              <li>
                <strong>Ocean Mail Steamer</strong> — Intercontinental correspondence to London,
                Paris, Tokyo, New York, or Sydney, sailing over one to two days on the Route Atlas.
              </li>
            </ul>
          </section>

          <section className="legal-section">
            <h2>Postal Identity &amp; Addressing</h2>
            <p>
              Each correspondent receives a canonical PO Box code (such as{' '}
              <code>BD-1000-8842A</code>) and may permanently claim a unique{' '}
              <code>@{POSTAL_EMAIL_DOMAIN}</code> postal address for in-app correspondence. First-time
              visitors can also send an introductory letter with a 7-day provisional handle without
              creating an account first, then lock that handle permanently whenever they are ready.
            </p>
          </section>

          <section className="legal-section">
            <h2>Craftsmanship &amp; Privacy by Design</h2>
            <p>
              Choose from four cotton paper stocks, four archival inks, twelve English and Bengali
              typefaces, hand-engraved stamps, and colored wax seals. Correspondents who enable the
              PO Box Encryption Vault protect letter bodies with client-side RSA-OAEP and AES-GCM
              encryption before a single byte leaves their browser.
            </p>
          </section>

          <footer className="legal-footer">
            <Link href="/" className="icon-btn btn-crimson">
              Open the Writing Desk
            </Link>
            <Link href="/privacy" className="icon-btn">
              Read Privacy Policy →
            </Link>
          </footer>
        </div>
      </main>
    </div>
  );
}
