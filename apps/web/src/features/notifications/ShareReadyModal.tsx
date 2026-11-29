'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/Icon';
import { Modal } from '@/components/Modal';
import { apiFetch } from '@/lib/diagnostics/api';

type Guest = {
  id: string;
  name: string;
  token: string;
  phone: string;
  rsvp: { status: 'yes' | 'no' | 'pending' };
  photoNotify: { email: string };
};

const waHref = (phone: string, text: string) =>
  `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
const viberHref = (text: string) => `viber://forward?text=${encodeURIComponent(text)}`;

/**
 * UC-44: guests without an email get their personal gallery link through WhatsApp,
 * Viber or copy; coming guests by default, with a name search. These shares are not
 * recorded as "sent".
 */
export function ShareReadyModal({
  eventId,
  partner1,
  partner2,
  galleryOpen,
  onClose,
}: {
  eventId: string;
  partner1: string;
  partner2: string;
  galleryOpen: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('notifications');
  const [guests, setGuests] = useState<Guest[]>([]);
  const [query, setQuery] = useState('');
  const [onlyComing, setOnlyComing] = useState(true);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const response = await apiFetch(`/api/weddings/${encodeURIComponent(eventId)}/guests`);
      const body = (await response.json().catch(() => ({}))) as { guests?: Guest[] };
      if (!cancelled) setGuests(body.guests ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const list = useMemo(
    () =>
      guests
        .filter((guest) => !guest.photoNotify.email)
        .filter((guest) => !onlyComing || guest.rsvp.status === 'yes')
        .filter((guest) => guest.name.toLowerCase().includes(query.toLowerCase().trim())),
    [guests, onlyComing, query],
  );

  const message = (guest: Guest) =>
    `${t('readyIntro', { name: guest.name })} ${window.location.origin}/i/${guest.token}/galerija\n${t('signature', {
      p1: partner1,
      p2: partner2,
    })}`;

  const copy = async (guest: Guest) => {
    try {
      await navigator.clipboard.writeText(message(guest));
      setCopied(guest.id);
    } catch {
      setCopied(null);
    }
  };

  return (
    <Modal
      title={t('share.title')}
      closeLabel={t('common:actions.close')}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {t('share.done')}
        </button>
      }
    >
      <div className="stack" style={{ '--gap': '14px' } as CSSProperties}>
        <p className="muted small">{t('share.intro')}</p>
        {!galleryOpen ? (
          <div className="form-error" role="alert">
            {t('share.closed')} <Link href="/app/podesavanja">{t('openInSettings')}</Link>.
          </div>
        ) : null}
        <div className="row between">
          <input
            className="input grow"
            style={{ maxWidth: 320 }}
            placeholder={t('guests:searchPlaceholder')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={t('guests:search')}
          />
          <label className="check" style={{ minHeight: 0 }}>
            <input type="checkbox" checked={onlyComing} onChange={(event) => setOnlyComing(event.target.checked)} />{' '}
            {t('share.onlyComing')}
          </label>
        </div>
        {list.length === 0 ? (
          <div className="empty">
            <span className="muted">{t('share.empty')}</span>
          </div>
        ) : (
          <ul
            className="stack"
            style={
              {
                listStyle: 'none',
                margin: 0,
                padding: 0,
                '--gap': '0',
                maxHeight: 420,
                overflowY: 'auto',
              } as CSSProperties
            }
          >
            {list.map((guest) => (
              <li
                key={guest.id}
                className="row between"
                style={{ padding: '10px 0', borderBottom: '1px solid #f0ebe2', '--gap': '10px' } as CSSProperties}
              >
                <div className="stack grow" style={{ '--gap': '0', minWidth: 160 } as CSSProperties}>
                  <strong style={{ fontWeight: 500 }}>{guest.name}</strong>
                  <span className="xs muted">{guest.phone || t('share.noPhone')}</span>
                </div>
                <div className="row" style={{ '--gap': '6px', flexWrap: 'nowrap' } as CSSProperties}>
                  <a
                    className="btn btn-soft btn-sm"
                    href={waHref(guest.phone, message(guest))}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={t('share.whatsappAria', { name: guest.name })}
                  >
                    <Icon name="whatsapp" size={16} /> WhatsApp
                  </a>
                  <a
                    className="btn btn-soft btn-sm"
                    href={viberHref(message(guest))}
                    aria-label={t('share.viberAria', { name: guest.name })}
                  >
                    Viber
                  </a>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copy(guest)}>
                    {copied === guest.id ? t('common:actions.copied') : t('common:actions.copy')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
