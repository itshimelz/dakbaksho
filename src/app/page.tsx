import { PostalDeskApp } from '@/components/PostalDeskApp';
import { getInitialDeskUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const initialUser = await getInitialDeskUser();
  return <PostalDeskApp initialUser={initialUser} />;
}
