'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'next/navigation';

import { FormError } from '@/components/auth/AuthShell';
import { apiFetch } from '@/lib/diagnostics/api';

type AdminDesignRequest = {
  id: string;
  colors: string;
  deadline: string;
  description: string;
  contactPhone: string;
  status: 'received' | 'in_progress' | 'review' | 'done';
  designerNote: string;
  createdAt: string;
  organizer: { id: string; email: string; name: string; phone: string };
  event: { id: string; type: 'wedding' | 'celebration'; partner1: string; partner2: string; occasion: string; slug: string };
};

export function DesignRequestsPage() {
  const { t, i18n } = useTranslation(['invite', 'common']);
  const router = useRouter();
  const [requests, setRequests] = useState<AdminDesignRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    const response = await apiFetch('/api/admin/design-requests');
    if (response.status === 401) return router.push('/login');
    if (!response.ok) return setError(`HTTP ${response.status}`);
    const body = (await response.json()) as { requests: AdminDesignRequest[] };
    setRequests(body.requests);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = async (request: AdminDesignRequest, patch: { status?: AdminDesignRequest['status']; designerNote?: string }) => {
    setBusyId(request.id);
    setError(null);
    const response = await apiFetch(`/api/admin/design-requests/${request.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(patch),
    });
    setBusyId(null);
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      setError(body.message ?? `HTTP ${response.status}`);
      return;
    }
    await load();
  };

  const locale = (i18n.resolvedLanguage ?? 'sr') as 'sr' | 'en' | 'ru';
  const statusBadgeClass = (status: AdminDesignRequest['status']) => {
    if (status === 'done') return 'badge badge-yes';
    if (status === 'in_progress') return 'badge badge-info';
    if (status === 'review') return 'badge badge-pending';
    return 'badge badge-pending';
  };

  return (
    <div className="stack" style={{ '--gap': '18px' }}>
      <div className="page-head">
        <div className="stack" style={{ '--gap': '6px' }}>
          <p className="eyebrow">Custom dizajn</p>
          <h1>Zahtevi organizatora</h1>
        </div>
      </div>
      {error ? <FormError>{error}</FormError> : null}
      {requests.length === 0 ? (
        <div className="empty"><span className="muted">Nema poslatih zahteva.</span></div>
      ) : (
        <div className="stack" style={{ '--gap': '12px' }}>
          {requests.map((request) => (
            <article key={request.id} className="card stack" style={{ '--gap': '12px' }}>
              <div className="row between" style={{ flexWrap: 'wrap' }}>
                <div className="stack" style={{ '--gap': '4px' }}>
                  <strong>{request.organizer.name || request.event.partner1}</strong>
                  <span className="small muted">{request.organizer.email}</span>
                </div>
                <a className="btn btn-primary" href={`tel:${request.contactPhone}`}>
                  Pozovi {request.contactPhone}
                </a>
              </div>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <span className="badge">{request.event.slug}</span>
                <span className="badge">Potrebno do {request.deadline}</span>
              </div>
              {request.colors ? <p className="small"><strong>Boje:</strong> {request.colors}</p> : null}
              {request.description ? <p>{request.description}</p> : <p className="muted small">Opis nije naveden.</p>}
              <span className="xs muted">
                {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(request.createdAt))}
              </span>
              <div
                className="stack"
                style={{
                  '--gap': '10px',
                  padding: '12px',
                  borderRadius: '12px',
                  background: 'var(--bg)',
                  border: '1px solid var(--line)',
                }}
              >
                <div className="row between" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
                  <strong className="small">Status zahteva</strong>
                  <span className={statusBadgeClass(request.status)}>
                    {t(`invite:custom.requestStatus.${request.status}`)}
                  </span>
                </div>
                <div className="row" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <label className="field grow" style={{ minWidth: 220 }}>
                    <span>Promeni status</span>
                    <select
                      className="select"
                      value={request.status}
                      disabled={busyId === request.id}
                      onChange={(event) => void update(request, { status: event.target.value as AdminDesignRequest['status'] })}
                    >
                      {(['received', 'in_progress', 'review', 'done'] as const).map((value) => (
                        <option key={value} value={value}>{t(`invite:custom.requestStatus.${value}`)}</option>
                      ))}
                    </select>
                  </label>
                <label className="field grow" style={{ minWidth: 260 }}>
                  <span>Napomena organizatoru</span>
                  <input
                    className="input"
                    defaultValue={request.designerNote}
                    onBlur={(event) => {
                      if (event.target.value !== request.designerNote) {
                        void update(request, { designerNote: event.target.value });
                      }
                    }}
                  />
                </label>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
