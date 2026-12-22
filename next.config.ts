import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    formats: ['image/webp'],
    unoptimized: false,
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
};

export default nextConfig;
