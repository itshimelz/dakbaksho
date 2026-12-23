import type { Metadata } from 'next';
import { PostalDeskApp } from '@/components/PostalDeskApp';

export const metadata: Metadata = {
  title: 'Edit Profile',
  description: 'Edit your Dakbaksho display name, home post office, bio, wax seal, handle visibility, and mail privacy preferences.',
  robots: { index: false, follow: false },
};

export default function EditProfilePage() {
  return <PostalDeskApp initialTab="profile_edit" />;
}
