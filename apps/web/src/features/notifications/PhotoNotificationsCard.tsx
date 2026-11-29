'use client';

import Link from 'next/link';
import { useEffect, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/Icon';
import { FormError } from '@/components/auth/AuthShell';

import { fetchNotificationSummary, type NotificationResult, type NotificationSummary } from './api';
import { NotifyGuestsModal } from './NotifyGuestsModal';
import { ShareReadyModal } from './ShareReadyModal';

/**
 * Dashboard "Photos for guests" (UC-16): gallery open/closed, how many addresses
 * wait for the email (and how many came via QR), already notified, guests without
 * email, and the entries to UC-43 (email) and UC-44 (WhatsApp/Viber).
 */
export function PhotoNotificationsCard({
  eventId,
  partner1,
  partner2,
}: {
  eventId: string;
  partner1: string;
  partner2: string;
}) {
  const { t } = useTranslation('dashboard');
  const [summary, setSummary] = useState<NotificationSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<'email' | 'share' | null>(null);
  const [result, setResult] = useState<NotificationResult | null>(null);

  // Bumped after a send so the numbers are loaded again.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchNotificationSummary(eventId)
      .then((next) => {
        if (cancelled) return;
        setSummary(next);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : String(caught));
      });
    return () => {
      cancelled = true;
    };
  }, [eventId, version]);

  const onSent = (sent: NotificationResult) => {
    setResult(sent);
    setModal(null);
    setVersion((value) => value + 1);
  };

  return (
    <section className="card stack" aria-labelledby="notify-h" data-testid="photo-notifications">
      <div className="row between">
        <h2 id="notify-h">{t('notify.title')}</h2>
        {summary ? (
          <span className={`badge ${summary.galleryOpen ? 'badge-yes' : 'badge-no'}`} style={{ fontSize: 12 }}>
            {summary.galleryOpen ? t('notify.galleryOpen') : t('notify.galleryClosed')}
          </span>
        ) : null}
      </div>
      {error ? <FormError>{error}</FormError> : null}
      {summary ? (
        <>
          <ul
            className="stack small"
            style={{ listStyle: 'none', margin: 0, padding: 0, '--gap': '4px', color: 'var(--ink-2)' } as CSSProperties}
          >
            <li>
              <strong style={{ fontWeight: 500 }}>{summary.toSend}</strong> {t('notify.toSend')}
              {summary.subscribersPending ? ` ${t('notify.viaQr', { count: summary.subscribersPending })}` : ''}
            </li>
            <li>
              <strong style={{ fontWeight: 500 }}>{summary.alreadySent}</strong> {t('notify.alreadySent')}
            </li>
            <li>
              <strong style={{ fontWeight: 500 }}>{summary.guestsWithoutEmail}</strong> {t('notify.withoutEmail')}
            </li>
          </ul>
          {!summary.galleryOpen ? (
            <p className="xs muted">
              {t('notify.openFirst')} <Link href="/app/podesavanja">{t('notify.openFirstLink')}</Link>.
            </p>
          ) : null}
          {result ? (
            <div className="stack" style={{ '--gap': '4px' } as CSSProperties}>
              <p className="small" role="status">
                {t('notifications:sentToast', { count: result.sent })}
              </p>
              {result.failed ? (
                <p className="small">{t('notifications:failedNote', { count: result.failed })}</p>
              ) : null}
            </div>
          ) : null}
          <div className="row" style={{ '--gap': '8px' } as CSSProperties}>
            <button type="button" className="btn btn-primary" onClick={() => setModal('email')}>
              <Icon name="mail" size={18} /> {t('notifications:notifyButton')}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => setModal('share')}>
              <Icon name="whatsapp" size={18} /> WhatsApp / Viber
            </button>
          </div>
        </>
      ) : null}
      {modal === 'email' && summary ? (
        <NotifyGuestsModal eventId={eventId} summary={summary} onClose={() => setModal(null)} onSent={onSent} />
      ) : null}
      {modal === 'share' && summary ? (
        <ShareReadyModal
          eventId={eventId}
          partner1={partner1}
          partner2={partner2}
          galleryOpen={summary.galleryOpen}
          onClose={() => setModal(null)}
        />
      ) : null}
    </section>
  );
}
