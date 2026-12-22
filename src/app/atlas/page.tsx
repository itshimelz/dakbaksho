import type { Metadata } from 'next';
import { PostalDeskApp } from '@/components/PostalDeskApp';

export const metadata: Metadata = {
  title: 'Route Atlas',
  description: 'Explore active postal routes across the 2D and 3D Route Atlas.',
  alternates: {
    canonical: '/atlas',
  },
  openGraph: {
    title: 'Route Atlas — Dakbaksho',
    description: 'Explore active postal routes across the 2D and 3D Route Atlas.',
    url: '/atlas',
  },
};

export default function AtlasPage() {
  return <PostalDeskApp initialTab="atlas" />;
}
