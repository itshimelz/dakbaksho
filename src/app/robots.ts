import type { MetadataRoute } from 'next';

const BASE_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://dakbaksho.org').replace(/\/+$/, '');

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/about', '/privacy', '/terms', '/contact', '/atlas', '/u/'],
        disallow: [
          '/api/',
          '/l/',
          '/letterbox',
          '/transit',
          '/keepsakes',
          '/profile', '/profile/edit', '/profile/shared',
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
