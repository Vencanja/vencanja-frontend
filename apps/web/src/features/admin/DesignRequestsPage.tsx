'use client';

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'next/navigation';

import { FormError } from '@/components/auth/AuthShell';
import { apiFetch } from '@/lib/diagnostics/api';

type AdminDesignRequest = {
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
                <span className="badge">{t(`invite:custom.styles.${request.style}`)}</span>
                <span className="badge">{t(`invite:custom.budgets.${request.budget}`)}</span>
                {request.deadline ? <span className="badge">Do {request.deadline}</span> : null}
              </div>
              {request.colors ? <p className="small"><strong>Boje:</strong> {request.colors}</p> : null}
              <p>{request.description}</p>
              {request.likedTemplateIds.length ? (
                <p className="small muted">Inspiracija: {request.likedTemplateIds.join(', ')}</p>
              ) : null}
              <span className="xs muted">
                {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(request.createdAt))}
              </span>
              <div className="row" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <label className="field grow" style={{ minWidth: 220 }}>
                  <span>Status</span>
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
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
