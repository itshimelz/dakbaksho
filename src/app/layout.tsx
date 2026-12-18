import type { Metadata, Viewport } from 'next';
import {
  Atma,
  Caveat,
  Cormorant_Garamond,
  Dancing_Script,
  EB_Garamond,
  Galada,
  Hind_Siliguri,
  Kalam,
  Libre_Baskerville,
  Noto_Serif_Bengali,
  Playfair_Display,
  Special_Elite,
  Tiro_Bangla,
} from 'next/font/google';
import { PwaBootstrap } from '@/components/pwa/PwaBootstrap';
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
  preload: false,
});

const specialElite = Special_Elite({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-stamp-next',
  display: 'swap',
  preload: false,
});

const libreBaskerville = Libre_Baskerville({
  subsets: ['latin'],
  weight: ['400', '700'],
  style: ['normal', 'italic'],
  variable: '--font-chancery-next',
  display: 'swap',
  preload: false,
});

const playfairDisplay = Playfair_Display({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-gazette-next',
  display: 'swap',
  preload: false,
});

const dancingScript = Dancing_Script({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-cursive-next',
  display: 'swap',
  preload: false,
});

const kalam = Kalam({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-inkpen-next',
  display: 'swap',
  preload: false,
});

const hindSiliguri = Hind_Siliguri({
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600'],
  variable: '--font-bn-official-next',
  display: 'swap',
  preload: false,
});

const tiroBangla = Tiro_Bangla({
  subsets: ['bengali', 'latin'],
  weight: ['400'],
  style: ['normal', 'italic'],
  variable: '--font-bn-classic-next',
  display: 'swap',
  preload: false,
});

const galada = Galada({
  subsets: ['bengali', 'latin'],
  weight: ['400'],
  variable: '--font-bn-hand-next',
  display: 'swap',
  preload: false,
});

const atma = Atma({
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600'],
  variable: '--font-bn-calligraphy-next',
  display: 'swap',
  preload: false,
});

const FONT_VARIABLES = [
  cormorant.variable,
  ebGaramond.variable,
  notoBengali.variable,
  caveat.variable,
  specialElite.variable,
  libreBaskerville.variable,
  playfairDisplay.variable,
  dancingScript.variable,
  kalam.variable,
  hindSiliguri.variable,
  tiroBangla.variable,
  galada.variable,
  atma.variable,
].join(' ');

export const metadata: Metadata = {
  applicationName: 'The 1886 Postal Desk',
  title: 'The 1886 Postal Desk — Vintage Letter Post',
  description:
    'Compose, stamp, wax-seal, and dispatch authentic 1886 correspondence across 64 Bangladesh districts, upazila post offices, and 15 global postal hubs.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: '1886 Post',
  },
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F5EEDD' },
    { media: '(prefers-color-scheme: dark)', color: '#17110E' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={FONT_VARIABLES}>
      <body>
        <PwaBootstrap />
        {children}
      </body>
    </html>
  );
}
