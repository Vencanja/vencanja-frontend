import { businessDate } from '@uspomena/shared';
import { findEventForOwner, listGuests, toWeddingPayload } from '@uspomena/api/server-only';
import { redirect } from 'next/navigation';

import { PhotoNotificationsCard } from '@/features/notifications/PhotoNotificationsCard';
import { DashboardPhotos } from '@/features/photos/DashboardPhotos';
import { getServerAuth } from '@/lib/auth/server';
import { formatDate } from '@/lib/format';
import { getTranslator } from '@/lib/i18n/server';

export const metadata = { title: 'Pregled · Uspomena' };

const DAY_MS = 86_400_000;

/** UC-89: the warning bar starts 30 days before the automatic deletion. */
const deletionIsNear = (purgeAt: Date): boolean => purgeAt.getTime() - Date.now() <= 30 * DAY_MS;

/** Calendar days from today (Europe/Belgrade) to the event date. */
const daysUntil = (date: string): number =>
  Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${businessDate()}T00:00:00Z`)) / DAY_MS);

/**
 * Organizer dashboard: the welcome, the "N days until the wedding/celebration"
 * countdown (S1/S2), guest stats from the same service the API uses (D11) and the
 * client-loaded "new photos" strip with signed thumbnails (M4).
 */
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const supabase = await getServerAuth();
  const { data } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  if (!data.user) redirect('/login?next=%2Fapp');

  const event = await findEventForOwner(data.user.id);
  if (!event) redirect('/onboarding');

  const wedding = toWeddingPayload(event);
  const days = daysUntil(wedding.date);
  const { t, locale } = await getTranslator(wedding.type);
  const { welcome } = await searchParams;
  const guests = await listGuests(event.id);
  const stats = {
    invitations: guests.length,
    invited: guests.reduce((total, guest) => total + guest.maxPersons, 0),
    coming: guests.filter((guest) => guest.rsvpStatus === 'yes').reduce((total, guest) => total + guest.rsvpPersons, 0),
    declined: guests.filter((guest) => guest.rsvpStatus === 'no').length,
    waiting: guests.filter((guest) => guest.rsvpStatus === 'pending').length,
    opened: guests.filter((guest) => guest.openedAt).length,
  };

  const names =
    wedding.type === 'wedding'
      ? [wedding.partner1, wedding.partner2].filter(Boolean).join(' & ')
      : [wedding.partner1, wedding.occasion].filter(Boolean).join(' · ');

  // "Do venčanja još 200 dana": the day count is pluralized like in the prototype.
  const dayCount = t('common:count.days', { count: days });
  const countdown =
    days > 0
      ? t(wedding.type === 'wedding' ? 'dashboard.daysLeft' : 'dashboard.celebrationDaysLeft', { days: dayCount })
      : wedding.type === 'wedding'
        ? t('dashboard.weddingPassed')
        : t('dashboard.celebrationPassed');

  // UC-89: from 30 days before the automatic deletion a warning bar links to the download.
  const purgeSoon = !event.purgedAt && deletionIsNear(event.purgeAt);
  const retentionBar = event.purgedAt
    ? {
        text: t('dashboard:retention.deleted', { date: formatDate(businessDate(event.purgedAt), locale) }),
        link: false,
      }
    : purgeSoon
      ? { text: t('dashboard:retention.soon', { date: formatDate(businessDate(event.purgeAt), locale) }), link: true }
      : null;

  return (
    <div className="stack" style={{ '--gap': '24px', maxWidth: 720 } as React.CSSProperties}>
      {retentionBar ? (
        <div
          className="row between"
          role="status"
          data-testid="retention-bar"
          style={{ padding: '12px 16px', borderRadius: 12, background: '#FFF7E6', border: '1px solid #F0DDB0' }}
        >
          <span className="small">{retentionBar.text}</span>
          {retentionBar.link ? (
            <a className="btn btn-sm btn-primary" href="/app/fotografije">
              {t('dashboard:retention.download')}
            </a>
          ) : null}
        </div>
      ) : null}
      <section className="card stack" style={{ '--gap': '10px' } as React.CSSProperties}>
        {welcome ? <p className="muted small">{t('dashboard.welcome')}</p> : null}
        <p className="eyebrow">{wedding.type === 'wedding' ? t('onboarding.wedding') : t('onboarding.celebration')}</p>
        <h1 style={{ fontSize: 32 }}>{t('dashboard.hello').replace('{{names}}', names)}</h1>
        <p data-testid="countdown" style={{ fontFamily: 'var(--serif)', fontSize: 26 }}>
          {countdown}
        </p>
        <p className="small muted" data-testid="event-date">
          {formatDate(wedding.date, locale)}
        </p>

        <div className="grid-cards" role="group" aria-label={t('dashboard:stats.label')} style={{ marginTop: 8 }}>
          <div className="stat">
            <span className="eyebrow">{t('dashboard:stats.invited')}</span>
            <strong>{stats.invited}</strong>
            <span className="xs muted">{t('dashboard:stats.invitations', { count: stats.invitations })}</span>
          </div>
          <div className="stat">
            <span className="eyebrow">{t('dashboard:stats.coming')}</span>
            <strong>{stats.coming}</strong>
            <span className="xs muted">{t('dashboard:stats.declined', { count: stats.declined })}</span>
          </div>
          <div className="stat">
            <span className="eyebrow">{t('dashboard:stats.waiting')}</span>
            <strong>{stats.waiting}</strong>
            <span className="xs muted">{t('dashboard:stats.opened', { count: stats.opened })}</span>
          </div>
        </div>

        <div className="row" style={{ '--gap': '8px' } as React.CSSProperties}>
          <a className="btn btn-secondary" href="/app/gosti">
            {t('dashboard:addGuests')}
          </a>
          <a className="btn btn-secondary" href="/app/pozivnica">
            {t('dashboard:editInvitation')}
          </a>
        </div>
      </section>
      <DashboardPhotos eventId={event.id} />
      <PhotoNotificationsCard eventId={event.id} partner1={wedding.partner1} partner2={wedding.partner2} />
    </div>
  );
}
