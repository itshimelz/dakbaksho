import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    formats: ['image/webp'],
    unoptimized: false,
  },
  experimental: {
    optimizePackageImports: ['d3-geo', 'topojson-client'],
  },
};

export default nextConfig;
