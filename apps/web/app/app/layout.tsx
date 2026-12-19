import { businessDate } from '@uspomena/shared';
import { findEventForOwner, getProfileById } from '@uspomena/api/server-only';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { AppShell } from '@/components/AppShell';
import { getServerAuth } from '@/lib/auth/server';
import { LocaleProvider } from '@/lib/i18n/client';
import { formatDate } from '@/lib/format';
import { getTranslator } from '@/lib/i18n/server';

/**
 * Organizer shell and the single server-side onboarding redirect (API 409 is the
 * real boundary). The signed-out redirect is already handled by `proxy.ts`.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const supabase = await getServerAuth();
  const { data } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  if (!data.user) redirect('/login?next=%2Fapp');

  const profile = await getProfileById(data.user.id);
  if (!profile || !profile.onboardedAt) redirect('/onboarding');
  // UC-05: the superadmin belongs in /admin, an organizer in /app.
  if (profile.role === 'superadmin') redirect('/admin');

  const event = await findEventForOwner(profile.id);
  const { locale, t } = await getTranslator(event?.type ?? 'wedding');
  return (
    <LocaleProvider locale={locale} eventType={event?.type ?? 'wedding'}>
      <AppShell
        nav={{
          dashboard: t('app.nav.dashboard'),
          guests: t('app.nav.guests'),
          invitation: t('app.nav.invitation'),
          photos: t('common:nav.photos'),
          bigAlbum: t('common:nav.bigAlbum'),
          customDesign: t('common:nav.customDesign'),
          settings: t('app.nav.settings'),
        }}
        hasPhone={Boolean(profile.phone)}
        logoutLabel={t('dashboard.logout')}
        menuLabel={t('common:nav.mainMenu')}
        closeLabel={t('common:actions.close')}
        phoneCopy={{
          title: t('phone.requiredTitle'),
          text: t('phone.requiredText'),
          label: t('phone.label'),
          save: t('phone.save'),
          willSave: t('phone.willSave'),
          logout: t('onboarding.logout'),
        }}
      >
        {event?.purgedAt ? (
          <div
            role="status"
            data-testid="archived-bar"
            className="small"
            style={{
              padding: '12px 16px',
              borderRadius: 12,
              background: '#F4EDE4',
              border: '1px solid #E4D6C3',
              marginBottom: 20,
            }}
          >
            {t('dashboard:retention.deleted', { date: formatDate(businessDate(event.purgedAt), locale) })}
          </div>
        ) : null}
        {children}
      </AppShell>
    </LocaleProvider>
  );
}
