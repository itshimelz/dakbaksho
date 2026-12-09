import type { Metadata, Viewport } from 'next';
import { Caveat, Cormorant_Garamond, EB_Garamond, Noto_Serif_Bengali, Special_Elite } from 'next/font/google';
import './globals.css';

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-display-next',
  display: 'swap',
});

const ebGaramond = EB_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-body-next',
  display: 'swap',
});

const notoBengali = Noto_Serif_Bengali({
  subsets: ['bengali'],
  weight: ['400', '600'],
  variable: '--font-bengali-next',
  display: 'swap',
});

const caveat = Caveat({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-hand-next',
  display: 'swap',
});

const specialElite = Special_Elite({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-stamp-next',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'The 1886 Postal Desk — Vintage Letter Post',
  description:
    'Compose, stamp, wax-seal, and dispatch authentic 1886 correspondence across 64 Bangladesh districts and 15 global postal hubs.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1E1713',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${cormorant.variable} ${ebGaramond.variable} ${notoBengali.variable} ${caveat.variable} ${specialElite.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
