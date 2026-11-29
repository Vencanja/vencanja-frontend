'use client';

import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/Icon';
import { Modal } from '@/components/Modal';
import { FormError } from '@/components/auth/AuthShell';

import { sendNotifications, type NotificationResult, type NotificationSummary } from './api';

/**
 * UC-43 "Notify guests that the photos are ready": who gets an email (guests + QR
 * addresses), who already got one, who has no email, a preview of one email and
 * "Send (N)". Disabled while the gallery is closed or nobody is waiting.
 */
export function NotifyGuestsModal({
  eventId,
  summary,
  onClose,
  onSent,
}: {
  eventId: string;
  summary: NotificationSummary;
  onClose: () => void;
  onSent: (result: NotificationResult) => void;
}) {
  const { t } = useTranslation('notifications');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      onSent(await sendNotifications(eventId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSending(false);
    }
  };

  const sample = summary.sample;
  return (
    <Modal
      title={t('notifyButton')}
      closeLabel={t('common:actions.close')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-soft" onClick={onClose}>
            {t('common:actions.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void send()}
            disabled={!summary.galleryOpen || !summary.toSend || sending}
          >
            {sending ? t('sending') : summary.toSend ? t('send', { count: summary.toSend }) : t('nobody')}
          </button>
        </>
      }
    >
      <div className="stack" style={{ '--gap': '16px' } as CSSProperties}>
        {!summary.galleryOpen ? (
          <div className="form-error" role="alert">
            {t('closedEmail')} <Link href="/app/podesavanja">{t('openInSettings')}</Link>.
          </div>
        ) : null}
        {error ? <FormError>{error}</FormError> : null}

        <div className="grid-cards" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
          <div className="card stat" data-testid="notify-to-send">
            <span className="muted small">{t('stats.willGet')}</span>
            <strong>{summary.toSend}</strong>
            <span className="xs muted">
              {t('stats.guests', { count: summary.guestsPending })}
              {summary.subscribersPending ? ` + ${t('stats.viaQr', { count: summary.subscribersPending })}` : ''}
            </span>
          </div>
          <div className="card stat">
            <span className="muted small">{t('stats.alreadySent')}</span>
            <strong>{summary.alreadySent}</strong>
            <span className="xs muted">{t('stats.notAgain')}</span>
          </div>
          <div className="card stat">
            <span className="muted small">{t('stats.withoutEmail')}</span>
            <strong>{summary.guestsWithoutEmail}</strong>
            <span className="xs muted">{t('stats.useWhatsapp')}</span>
          </div>
        </div>
        {summary.subscribersBlocked > 0 ? (
          <p className="xs muted">{t('subscribersBlocked', { count: summary.subscribersBlocked })}</p>
        ) : null}

        {sample ? (
          <div className="stack" style={{ '--gap': '6px' } as CSSProperties} data-testid="email-preview">
            <span className="small" style={{ fontWeight: 500, color: 'var(--ink-2)' }}>
              {t('preview')}
            </span>
            <div style={{ border: '1px solid var(--line)', borderRadius: 14, overflow: 'hidden' }}>
              <div
                className="stack"
                style={
                  {
                    '--gap': '2px',
                    padding: '12px 16px',
                    background: 'var(--bg)',
                    borderBottom: '1px solid var(--line)',
                  } as CSSProperties
                }
              >
                <span className="xs muted">{t('to', { email: sample.to })}</span>
                <strong style={{ fontWeight: 500 }}>{sample.subject}</strong>
              </div>
              <div className="stack" style={{ '--gap': '12px', padding: 16 } as CSSProperties}>
                <p>{sample.intro}</p>
                <span className="btn btn-primary" style={{ alignSelf: 'flex-start', pointerEvents: 'none' }}>
                  <Icon name="image" size={16} /> {sample.button}
                </span>
                <span className="xs muted" style={{ wordBreak: 'break-all' }}>
                  {sample.link}
                </span>
                <p className="serif" style={{ fontSize: 18 }}>
                  {sample.signature}
                </p>
              </div>
            </div>
            <span className="xs muted">{t('previewHint')}</span>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
