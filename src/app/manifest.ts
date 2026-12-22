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
        src: '/icon.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/apple-icon',
        sizes: '180x180',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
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
