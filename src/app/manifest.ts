import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Dakbaksho',
    short_name: 'Dakbaksho',
    description:
      'Compose, wax-seal, and dispatch slow-mail correspondence across 64 Bangladesh districts, upazila post offices, and 15 global postal hubs.',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'portrait-primary',
    background_color: '#F5EEDD',
    theme_color: '#F5EEDD',
    categories: ['social', 'lifestyle', 'utilities'],
    icons: [
      {
        src: '/icons/icon-192.png?v=2',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png?v=2',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-192.png?v=2',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-maskable-512.png?v=2',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/apple-touch-icon.png?v=2',
        sizes: '180x180',
        type: 'image/png',
        purpose: 'any',
      },
    ],
    shortcuts: [
      {
        name: 'Write a Letter',
        short_name: 'Write',
        description: 'Open the Dakbaksho writing desk to compose a new letter',
        url: '/?source=pwa-shortcut',
      },
      {
        name: 'About Dakbaksho',
        short_name: 'About',
        description: 'Learn how Dakbaksho distance-based slow mail works',
        url: '/about',
      },
      {
        name: 'Privacy Policy',
        short_name: 'Privacy',
        description: 'Review encryption and correspondence privacy practices',
        url: '/privacy',
      },
    ],
  };
}
