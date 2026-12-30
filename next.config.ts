import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  compress: true,
  reactStrictMode: true,
  htmlLimitedBots: /[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Facebot|meta-externalagent|meta-externalfetcher|Messenger|TelegramBot|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|Pinterest|Iframely|Embedly|SkypeUriPreview|Yeti|googleweblight/i,
  images: {
    formats: ['image/avif', 'image/webp'],
    unoptimized: false,
  },
  async headers() {
    return [
      {
        source: '/assets/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, must-revalidate',
          },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      { source: '/icon', destination: '/icon.png' },
      { source: '/favicon.ico', destination: '/icon.png' },
    ];
  },
  experimental: {
    optimizePackageImports: ['d3-geo', 'topojson-client'],
  },
  webpack(config, { dev }) {
    if (dev) {
      config.cache = {
        type: 'memory',
        maxGenerations: 1,
      };
    }
    return config;
  },
};

export default nextConfig;
