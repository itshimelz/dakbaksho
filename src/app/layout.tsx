import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import {
  Atma,
  Caveat,
  Cormorant_Garamond,
  Dancing_Script,
  EB_Garamond,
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
import './styles/web-craft.css';
import './styles/profile-craft.css';

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-display-next',
  display: 'swap',
});

const ebGaramond = EB_Garamond({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-body-next',
  display: 'swap',
});

const notoBengali = Noto_Serif_Bengali({
  subsets: ['bengali'],
  variable: '--font-bengali-next',
  display: 'swap',
});

const caveat = Caveat({
  subsets: ['latin'],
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
  style: ['normal', 'italic'],
  variable: '--font-gazette-next',
  display: 'swap',
  preload: false,
});

const dancingScript = Dancing_Script({
  subsets: ['latin'],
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

const atma = Atma({
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600'],
  variable: '--font-bn-calligraphy-next',
  display: 'swap',
  preload: false,
});

const alinurNobin = localFont({
  src: '../../public/fonts/AlinurNobin.woff2',
  weight: '400',
  style: 'normal',
  variable: '--font-bn-nobin-next',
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
  atma.variable,
  alinurNobin.variable,
].join(' ');

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://dakbaksho.org'),
  applicationName: 'Dakbaksho',
  title: 'Dakbaksho — Vintage Letter Post',
  description:
    'Compose, stamp, wax-seal, and dispatch authentic 1886 correspondence across 64 Bangladesh districts, upazila post offices, and 15 global postal hubs.',
  manifest: '/manifest.webmanifest',
  openGraph: {
    type: 'website',
    siteName: 'Dakbaksho',
    title: 'Dakbaksho — Vintage Letter Post',
    description:
      'Compose, stamp, wax-seal, and dispatch authentic 1886 correspondence across 64 Bangladesh districts, upazila post offices, and 15 global postal hubs.',
    images: [
      {
        url: '/og-image.jpg',
        width: 1024,
        height: 1024,
        alt: 'Dakbaksho — Slow letters across distance & time.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Dakbaksho — Vintage Letter Post',
    description:
      'Compose, stamp, wax-seal, and dispatch authentic 1886 correspondence across 64 Bangladesh districts, upazila post offices, and 15 global postal hubs.',
    images: ['/og-image.jpg'],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Dakbaksho',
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
