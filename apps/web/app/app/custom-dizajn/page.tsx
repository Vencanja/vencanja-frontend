import { findEventForOwner, getProfileById } from '@uspomena/api/server-only';
import { redirect } from 'next/navigation';

import { CustomDesignPage } from '@/features/invite/CustomDesignPage';
import { getServerAuth } from '@/lib/auth/server';

export const metadata = { title: 'Custom dizajn · Uspomena' };

export default async function CustomDesignRoute() {
  const supabase = await getServerAuth();
  const { data } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  if (!data.user) redirect('/login?next=%2Fapp%2Fcustom-dizajn');

  const [event, profile] = await Promise.all([
    findEventForOwner(data.user.id),
    getProfileById(data.user.id),
  ]);
  if (!event) redirect('/onboarding');
  if (!profile) redirect('/login');

  return <CustomDesignPage weddingId={event.id} phone={profile.phone} />;
}
