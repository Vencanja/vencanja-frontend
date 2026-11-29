'use client';

import { GALLERY_OPEN_MODES, GalleryOpenMode, galleryOpensAt, isGalleryOpen } from '@uspomena/shared';
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { FormError } from '@/components/auth/AuthShell';
import { apiFetch } from '@/lib/diagnostics/api';
import { formatDate } from '@/lib/format';

type Settings = {
  autoApprovePhotos: boolean;
  allowGeneralUpload: boolean;
  galleryOpen: GalleryOpenMode;
  galleryManualOpen: boolean;
  galleryViaQr: boolean;
};

type Wedding = { id: string; slug: string; city: string; date: string; settings: Settings };
type Form = { slug: string; city: string } & Settings;

const formOf = (wedding: Wedding): Form => ({ slug: wedding.slug, city: wedding.city, ...wedding.settings });

/**
 * Settings → event and photos (UC-54 – UC-56): the event address used by the QR
 * links, the city, auto-approval of new photos, QR uploads, when the guest gallery
 * opens (now / the day after the event / manually) and whether the QR link shows
 * the gallery. Saved with `PATCH /weddings/:id`; the demo-only data reset (UC-57)
 * stays in the demo.
 */
export function EventSettings({ origin }: { origin: string }) {
  const { t, i18n } = useTranslation('settings');
  const locale = (i18n.resolvedLanguage ?? 'sr') as 'sr' | 'en' | 'ru';
  const [wedding, setWedding] = useState<Wedding | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const response = await apiFetch('/api/weddings/current');
      const body = (await response.json().catch(() => ({}))) as { wedding?: Wedding; message?: string };
      if (cancelled) return;
      if (!response.ok || !body.wedding) return setError(body.message ?? `HTTP ${response.status}`);
      setWedding(body.wedding);
      setForm(formOf(body.wedding));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!form || !wedding) {
    return error ? <FormError>{error}</FormError> : null;
  }

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm({ ...form, [key]: value });
    setNotice(null);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    const { slug, city, ...settings } = form;
    const response = await apiFetch(`/api/weddings/${encodeURIComponent(wedding.id)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug: slug.trim(), city: city.trim(), settings }),
    });
    const body = (await response.json().catch(() => ({}))) as { wedding?: Wedding; message?: string };
    setSaving(false);
    if (!response.ok || !body.wedding) return setError(body.message ?? `HTTP ${response.status}`);
    setWedding(body.wedding);
    setForm(formOf(body.wedding));
    setNotice(t('saved'));
  };

  const afterWeddingDate = galleryOpensAt({
    date: wedding.date,
    settings: { galleryOpen: GalleryOpenMode.AFTER_WEDDING },
  });
  const hints: Record<GalleryOpenMode, string> = {
    [GalleryOpenMode.NOW]: t('gallery.nowHint'),
    [GalleryOpenMode.AFTER_WEDDING]: t('gallery.afterWeddingHint', {
      date: formatDate(afterWeddingDate, locale),
    }).replace(/\.\.$/, '.'),
    [GalleryOpenMode.MANUAL]: t('gallery.manualHint'),
  };
  const labels: Record<GalleryOpenMode, string> = {
    [GalleryOpenMode.NOW]: t('gallery.now'),
    [GalleryOpenMode.AFTER_WEDDING]: t('gallery.afterWedding'),
    [GalleryOpenMode.MANUAL]: t('gallery.manual'),
  };
  const openNow = isGalleryOpen({ date: wedding.date, settings: form });

  return (
    <form className="card stack" style={{ maxWidth: 720, marginTop: 24 } as CSSProperties} onSubmit={save}>
      {error ? <FormError>{error}</FormError> : null}
      <h2>{t('wedding.title')}</h2>
      <label className="field">
        <span>{t('wedding.slug')}</span>
        <input className="input" value={form.slug} onChange={(event) => set('slug', event.target.value)} />
        <span className="xs" data-testid="qr-upload-link">
          {`${origin}/w/${form.slug.trim()}/upload`}
        </span>
      </label>
      <label className="field">
        <span>{t('wedding.city')}</span>
        <input className="input" value={form.city} onChange={(event) => set('city', event.target.value)} />
      </label>

      <h2 style={{ marginTop: 10 }}>{t('common:nav.photos')}</h2>
      <label className="check">
        <input
          type="checkbox"
          checked={form.autoApprovePhotos}
          onChange={(event) => set('autoApprovePhotos', event.target.checked)}
        />
        <span>
          {t('photos.autoApprove')}
          <br />
          <span className="xs muted">{t('photos.autoApproveHint')}</span>
        </span>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={form.allowGeneralUpload}
          onChange={(event) => set('allowGeneralUpload', event.target.checked)}
        />
        <span>
          {t('photos.allowQr')}
          <br />
          <span className="xs muted">{t('photos.allowQrHint')}</span>
        </span>
      </label>

      <h2 style={{ marginTop: 10 }}>{t('gallery.title')}</h2>
      <fieldset className="stack" style={{ '--gap': '2px', border: 'none', padding: 0, margin: 0 } as CSSProperties}>
        <legend className="small" style={{ fontWeight: 500, color: 'var(--ink-2)', marginBottom: 4 }}>
          {t('gallery.when')}
        </legend>
        {GALLERY_OPEN_MODES.map((mode) => (
          <label key={mode} className="check">
            <input
              type="radio"
              name="galleryOpen"
              checked={form.galleryOpen === mode}
              onChange={() => set('galleryOpen', mode)}
            />
            <span>
              {labels[mode]}
              <br />
              <span className="xs muted">{hints[mode]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {form.galleryOpen === GalleryOpenMode.MANUAL ? (
        <label className="check" style={{ marginLeft: 32 }}>
          <input
            type="checkbox"
            checked={form.galleryManualOpen}
            onChange={(event) => set('galleryManualOpen', event.target.checked)}
          />
          <span>{t('gallery.manualOpen')}</span>
        </label>
      ) : null}
      <label className="check">
        <input
          type="checkbox"
          checked={form.galleryViaQr}
          onChange={(event) => set('galleryViaQr', event.target.checked)}
        />
        <span>
          {t('gallery.viaQr')}
          <br />
          <span className="xs muted">{t('gallery.viaQrHint')}</span>
        </span>
      </label>
      <p className="xs muted" data-testid="gallery-state">
        {openNow ? t('gallery.currentlyOpen') : t('gallery.currentlyClosed')}
      </p>
      {notice ? (
        <p className="small" role="status">
          {notice}
        </p>
      ) : null}
      <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={saving}>
        {t('common:actions.save')}
      </button>
    </form>
  );
}
