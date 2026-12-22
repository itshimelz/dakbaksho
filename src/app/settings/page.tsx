import type { Metadata } from 'next';
import { PostalDeskApp } from '@/components/PostalDeskApp';

export const metadata: Metadata = {
  title: 'Settings',
  robots: { index: false, follow: false },
  description: 'Customize Dakbaksho display, stationery defaults, privacy, and account preferences.',
};

export default function SettingsPage() {
  return <PostalDeskApp initialTab="settings" />;
}
