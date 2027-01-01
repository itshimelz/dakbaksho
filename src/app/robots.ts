import type { MetadataRoute } from 'next';

const BASE_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://dakbaksho.org').replace(/\/+$/, '');

const SOCIAL_PREVIEW_BOTS = [
  'facebookexternalhit',
  'Facebot',
  'Meta-ExternalAgent',
  'Meta-ExternalFetcher',
  'WhatsApp',
  'Twitterbot',
  'Discordbot',
  'TelegramBot',
  'Slackbot',
  'LinkedInBot',
  'Applebot',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      ...SOCIAL_PREVIEW_BOTS.map((bot) => ({
        userAgent: bot,
        allow: ['/', '/l/', '/u/', '/about', '/atlas', '/api/share/', '/og-image.jpg'],
        disallow: ['/admin', '/admin/', '/profile', '/settings', '/login', '/signup'],
      })),
      {
        userAgent: '*',
        allow: ['/', '/about', '/privacy', '/terms', '/contact', '/atlas', '/u/', '/og-image.jpg'],
        disallow: [
          '/api/',
          '/l/',
          '/letterbox',
          '/transit',
          '/keepsakes',
          '/profile',
          '/profile/edit',
          '/profile/shared',
          '/contacts',
          '/collection',
          '/settings',
          '/admin',
          '/admin/',
          '/login',
          '/signup',
        ],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
