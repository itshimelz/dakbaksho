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
  Newsreader,
  Noto_Serif_Bengali,
  Playfair_Display,
  Special_Elite,
  Tiro_Bangla,
} from 'next/font/google';
import { PwaBootstrap } from '@/components/pwa/PwaBootstrap';
import { QueryProvider } from '@/components/providers/QueryProvider';
import { TWITTER_SITE_HANDLE } from '@/lib/constants/social';
import './globals.css';
import './styles/web-craft.css';
import './styles/primitives.css';
import './styles/stamps.css';
import './styles/popover-scroll.css';
import './styles/archival-craft.css';

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-display-next',
  display: 'swap',
});

const newsreader = Newsreader({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-ui-next',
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
  newsreader.variable,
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

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://dakbaksho.org').replace(/\/+$/, '');

const APP_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Dakbaksho',
  alternateName: 'Dakbaksho — Vintage Letter Post',
  url: APP_URL,
  applicationCategory: 'CommunicationApplication',
  operatingSystem: 'Any',
  inLanguage: ['en', 'bn'],
  description:
    'Compose, stamp, wax-seal, and dispatch authentic 1886 slow correspondence across 64 Bangladesh districts, upazila post offices, and 15 global postal hubs.',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
};

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  applicationName: 'Dakbaksho',
  title: {
    default: 'Dakbaksho — Vintage Letter Post',
    template: '%s — Dakbaksho',
  },
  description:
    'Compose, stamp, wax-seal, and dispatch authentic 1886 correspondence across 64 Bangladesh districts, upazila post offices, and 15 global postal hubs.',
  keywords: [
    'Dakbaksho',
    'slow mail',
    'vintage letter post',
    'online letter writing',
    'Bangladesh post office',
    'wax seal letter',
    'encrypted letters',
    'pen pal',
    'Bengali letter',
  ],
  category: 'Communication',
  alternates: {
    canonical: '/',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  manifest: '/manifest.webmanifest',
  openGraph: {
    type: 'website',
    url: APP_URL,
    locale: 'en_US',
    siteName: 'Dakbaksho',
    title: 'Dakbaksho — Vintage Letter Post',
    description:
      'Compose, stamp, wax-seal, and dispatch authentic 1886 correspondence across 64 Bangladesh districts, upazila post offices, and 15 global postal hubs.',
    images: [
      {
        url: `${APP_URL}/og-image.jpg`,
        secureUrl: `${APP_URL}/og-image.jpg`,
        width: 1200,
        height: 630,
        type: 'image/jpeg',
        alt: 'Dakbaksho — Vintage Letter Post. Sealed slow-mail correspondence.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    site: TWITTER_SITE_HANDLE,
    creator: TWITTER_SITE_HANDLE,
    title: 'Dakbaksho — Vintage Letter Post',
    description:
      'Compose, stamp, wax-seal, and dispatch authentic 1886 correspondence across 64 Bangladesh districts, upazila post offices, and 15 global postal hubs.',
    images: [`${APP_URL}/og-image.jpg`],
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

const PREPAINT_BOOTSTRAP_SCRIPT = `(function(){try{var d=document.documentElement;var norm=(location.pathname||'/').replace(/\\/+$/,'')||'/';var isShell=norm==='/'||norm==='/transit'||norm==='/letterbox'||norm==='/atlas'||norm==='/keepsakes'||norm==='/collection'||norm==='/contacts'||norm==='/profile'||norm==='/profile/edit'||norm==='/profile/shared'||norm==='/settings';if(window.DakbakshoNative||/DakbakshoAndroid\\//i.test(navigator.userAgent)){d.classList.add('android-webview');}if(window.DakbakshoNative&&window.DakbakshoNative.hasNativeChrome&&window.DakbakshoNative.hasNativeChrome()&&isShell){d.classList.add('android-native-chrome');}var p=location.pathname||'/';var isDesk=p==='/'||p==='/transit'||p==='/letterbox'||p==='/keepsakes'||p==='/atlas';var seen=false;try{seen=localStorage.getItem('vintage_post_1886_intro_seen_v1')==='1';}catch(e){}var auto=/[?&]autostart=1(&|$)/.test(location.search);var red=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;var isMahogany=true;try{var pr=JSON.parse(localStorage.getItem('vintage_post_1886_prefs_v1')||'{}');if(pr&&pr.gaslampEnabled===false){isMahogany=false;}}catch(e){}d.classList.toggle('gaslamp-mode',isMahogany);if(document.body){document.body.classList.toggle('gaslamp-mode',isMahogany);}if(isDesk&&!seen&&!auto&&!red){d.setAttribute('data-intro-pending','1');window.setTimeout(function(){d.removeAttribute('data-intro-pending');},2200);}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${FONT_VARIABLES} gaslamp-mode`}>
      <body className="gaslamp-mode">
        <script
          dangerouslySetInnerHTML={{ __html: PREPAINT_BOOTSTRAP_SCRIPT }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(APP_JSON_LD) }}
        />
        <PwaBootstrap />
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
