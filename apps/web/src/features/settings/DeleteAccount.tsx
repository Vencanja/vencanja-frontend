'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { Modal } from '@/components/Modal';
import { FormError } from '@/components/auth/AuthShell';
import { signOut } from '@/lib/auth/actions';
import { apiFetch } from '@/lib/diagnostics/api';

/**
 * Settings → "Delete account" (UC-84, lean scope): explains what is deleted,
 * suggests downloading the photos first (UC-85), and only enables the button once
 * the event address is typed. On success the session is closed and the user lands
 * on the home page; no confirmation email is sent.
 */
export function DeleteAccount({ slug }: { slug: string }) {
  const { t } = useTranslation('settings');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = typed.trim().toLowerCase() === slug;

  const remove = async () => {
    setBusy(true);
    setError(null);
    const response = await apiFetch('/api/auth/me', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirmSlug: typed.trim() }),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      setBusy(false);
      return setError(t('deleteAccount.failed', { message: body.message ?? `HTTP ${response.status}` }));
    }
    await signOut();
    router.replace('/');
    router.refresh();
  };

  return (
    <section
      className="card stack"
      style={{ maxWidth: 720, marginTop: 24 } as CSSProperties}
      data-testid="delete-account"
    >
      <h2>{t('deleteAccount.title')}</h2>
      <p className="small muted">{t('deleteAccount.text')}</p>
      <button
        type="button"
        className="btn btn-danger"
        style={{ alignSelf: 'flex-start' }}
        onClick={() => setOpen(true)}
      >
        {t('deleteAccount.button')}
      </button>
      {open ? (
        <Modal
          title={t('deleteAccount.dialogTitle')}
          closeLabel={t('common:actions.close')}
          onClose={() => setOpen(false)}
          footer={
            <>
              <button type="button" className="btn btn-soft" onClick={() => setOpen(false)}>
                {t('common:actions.cancel')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={!matches || busy}
                onClick={() => void remove()}
              >
                {t('deleteAccount.confirm')}
              </button>
            </>
          }
        >
          <div className="stack" style={{ '--gap': '14px' } as CSSProperties}>
            <p>{t('deleteAccount.dialogText')}</p>
            <Link href="/app/fotografije" className="small">
              {t('deleteAccount.download')}
            </Link>
            <label className="field">
              <span>{t('deleteAccount.confirmLabel', { slug })}</span>
              <input
                className="input"
                value={typed}
                autoComplete="off"
                onChange={(event) => {
                  setTyped(event.target.value);
                  setError(null);
                }}
              />
            </label>
            {error ? <FormError>{error}</FormError> : null}
          </div>
        </Modal>
      ) : null}
    </section>
  );
}
