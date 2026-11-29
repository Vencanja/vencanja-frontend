'use client';

import { apiFetch } from '@/lib/diagnostics/api';

export type NotificationSummary = {
  galleryOpen: boolean;
  viaQr: boolean;
  toSend: number;
  guestsPending: number;
  subscribersPending: number;
  subscribersBlocked: number;
  alreadySent: number;
  guestsWithoutEmail: number;
  sample: { to: string; subject: string; intro: string; button: string; link: string; signature: string } | null;
};

export type NotificationResult = {
  sent: number;
  failed: number;
  sentAt: string;
  guestIds: string[];
  subscriberIds: string[];
};

const json = async <T>(response: Response): Promise<T> => {
  const body = (await response.json().catch(() => ({}))) as T & { message?: string };
  if (!response.ok) throw new Error(body.message ?? `HTTP ${response.status}`);
  return body;
};

export const fetchNotificationSummary = async (eventId: string): Promise<NotificationSummary> =>
  (
    await json<{ summary: NotificationSummary }>(
      await apiFetch(`/api/weddings/${encodeURIComponent(eventId)}/photo-notifications`),
    )
  ).summary;

export const sendNotifications = async (eventId: string): Promise<NotificationResult> =>
  json<NotificationResult>(
    await apiFetch(`/api/weddings/${encodeURIComponent(eventId)}/photo-notifications`, { method: 'POST' }),
  );
