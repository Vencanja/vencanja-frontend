'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { FormError } from '@/components/auth/AuthShell';
import { apiFetch } from '@/lib/diagnostics/api';
import { INVITATION_TEMPLATES } from '@/templates';

type DesignRequest = {
  id: string;
  style: string;
  budget: string;
  likedTemplateIds: string[];
  colors: string;
  deadline: string | null;
  description: string;
  contactPhone: string;
  status: 'received' | 'in_progress' | 'review' | 'done';
  designerNote: string;
  createdAt: string;
};

export function CustomDesignPage({ weddingId, phone }: { weddingId: string; phone: string }) {
  const { t, i18n } = useTranslation(['invite', 'common']);
  const [requests, setRequests] = useState<DesignRequest[]>([]);
  const [style, setStyle] = useState('romantic');
  const [budget, setBudget] = useState('from100to200');
  const [liked, setLiked] = useState<string[]>([]);
  const [colors, setColors] = useState('');
  const [deadline, setDeadline] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const response = await apiFetch(`/api/weddings/${weddingId}/design-requests`);
    if (!response.ok) return setError(`HTTP ${response.status}`);
    const body = (await response.json()) as { requests: DesignRequest[] };
    setRequests(body.requests);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weddingId]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setStatus(null);
    const response = await apiFetch(`/api/weddings/${weddingId}/design-requests`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        style,
        budget,
        likedTemplateIds: liked,
        colors,
        deadline: deadline || null,
        description,
      }),
    });
    setBusy(false);
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      setError(body.message ?? `HTTP ${response.status}`);
      return;
    }
    setStatus(t('invite:custom.sentToast'));
    setDescription('');
    setColors('');
    setDeadline('');
    setLiked([]);
    await load();
  };

  const statusText = (value: DesignRequest['status']) =>
    t(`invite:custom.requestStatus.${value}`);
  const locale = (i18n.resolvedLanguage ?? 'sr') as 'sr' | 'en' | 'ru';

  return (
    <div className="stack" style={{ '--gap': '18px' }}>
      <div className="page-head">
        <div className="stack" style={{ '--gap': '6px' }}>
          <p className="eyebrow">{t('invite:custom.eyebrow')}</p>
          <h1>{t('invite:custom.trackTitle')}</h1>
        </div>
      </div>

      {error ? <FormError>{error}</FormError> : null}
      {status ? <p role="status" className="small">{status}</p> : null}

      <div className="two-col">
        <form className="main card stack" onSubmit={submit}>
          <h2>{t('invite:custom.title')}</h2>
          <p className="muted small">{t('invite:custom.intro')}</p>
          <div className="stack" style={{ '--gap': '8px' }}>
            <span className="small">{t('invite:custom.likedTitle')}</span>
            <div className="row" style={{ '--gap': '8px', flexWrap: 'wrap' }}>
              {INVITATION_TEMPLATES.map((template) => (
                <button
                  type="button"
                  key={template.id}
                  className="btn btn-sm"
                  aria-pressed={liked.includes(template.id)}
                  onClick={() =>
                    setLiked((current) =>
                      current.includes(template.id)
                        ? current.filter((id) => id !== template.id)
                        : [...current, template.id],
                    )
                  }
                >
                  {t(`templates:items.${template.id}.name`)}
                </button>
              ))}
            </div>
          </div>
          <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <label className="field grow">
              <span>{t('invite:custom.style')}</span>
              <select className="select" value={style} onChange={(event) => setStyle(event.target.value)}>
                {['romantic', 'modern', 'boho', 'editorial', 'illustration'].map((value) => (
                  <option key={value} value={value}>{t(`invite:custom.styles.${value}`)}</option>
                ))}
              </select>
            </label>
            <label className="field grow">
              <span>{t('invite:custom.budget')}</span>
              <select className="select" value={budget} onChange={(event) => setBudget(event.target.value)}>
                {['upTo50', 'from50to100', 'from100to200', 'over200'].map((value) => (
                  <option key={value} value={value}>{t(`invite:custom.budgets.${value}`)}</option>
                ))}
              </select>
            </label>
            <label className="field grow">
              <span>{t('invite:custom.deadline')} {t('invite:custom.optional')}</span>
              <input className="input" type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} />
            </label>
          </div>
          <label className="field">
            <span>{t('invite:custom.colors')} {t('invite:custom.optional')}</span>
            <input className="input" value={colors} onChange={(event) => setColors(event.target.value)} />
          </label>
          <label className="field">
            <span>{t('invite:custom.description')}</span>
            <textarea
              className="textarea"
              rows={5}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t('invite:custom.descriptionPlaceholder')}
            />
          </label>
          <p className="small muted">{t('invite:custom.contact', { phone })}</p>
          <button type="submit" className="btn btn-primary" disabled={busy || !phone}>
            {busy ? t('common:actions.loading') : t('invite:custom.submit')}
          </button>
        </form>

        <section className="side stack" aria-label={t('invite:custom.requestList')}>
          <h2>{t('invite:custom.requestList')}</h2>
          {requests.length === 0 ? (
            <div className="empty"><span className="muted">{t('invite:custom.empty')}</span></div>
          ) : requests.map((request) => (
            <article key={request.id} className="card stack" style={{ '--gap': '10px' }}>
              <div className="row between">
                <strong>{t(`invite:custom.styles.${request.style}`)}</strong>
                <span className="badge badge-pending">{statusText(request.status)}</span>
              </div>
              <p className="small">{request.description}</p>
              {request.designerNote ? <p className="small"><strong>{t('invite:custom.designerNote')}:</strong> {request.designerNote}</p> : null}
              <span className="xs muted">
                {new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(request.createdAt))}
                {' · '}{t(`invite:custom.budgets.${request.budget}`)}
                {' · '}{request.contactPhone}
              </span>
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}
