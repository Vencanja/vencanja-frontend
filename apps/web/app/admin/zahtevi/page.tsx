import { redirect } from 'next/navigation';

import { WorkspaceShell } from '@/components/WorkspaceShell';
import { DesignRequestsPage } from '@/features/admin/DesignRequestsPage';
import { getProfileById } from '@uspomena/api/server-only';
import { getServerAuth } from '@/lib/auth/server';

export const metadata = { title: 'Custom zahtevi · Uspomena' };

export default async function AdminDesignRequestsRoute() {
  const supabase = await getServerAuth();
  const { data } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  if (!data.user) redirect('/login?next=%2Fadmin%2Fzahtevi');
  const profile = await getProfileById(data.user.id);
  if (!profile || profile.role !== 'superadmin') redirect('/app');

  return (
    <WorkspaceShell
      nav={[
        { href: '/admin', label: 'Nalozi' },
        { href: '/admin/zahtevi', label: 'Custom zahtevi' },
      ]}
      logoutLabel="Odjava"
      menuLabel="Glavni meni"
      closeLabel="Zatvori"
    >
      <DesignRequestsPage />
    </WorkspaceShell>
  );
}
