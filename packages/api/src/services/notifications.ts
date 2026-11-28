import { createHash, randomUUID } from 'node:crypto';

import { isGalleryOpen, parseLanguage, type Language } from '@uspomena/shared';
import { and, eq, inArray, isNull, lt, ne, or } from 'drizzle-orm';

import { getDb } from '../db/client.ts';
import { emailLog, events, guests, photoSubscribers } from '../db/schema.ts';
import { photosReadyCopy, renderPhotosReady } from '../emails/photos-ready.ts';
import { env } from '../env.ts';
import { ApiProblem } from '../errors.ts';
import { emailsSentTotal } from '../metrics.ts';
import { emailSender, type EmailMessage } from './email.ts';
import type { EventRow } from './events.ts';

/**
 * "Photos are ready" notifications (UC-43, UC-45, SYS-4, SPEC §6.4).
 *
 * Recipients are claimed atomically before anything is sent: one `UPDATE … WHERE
 * sent IS NULL AND (claim IS NULL OR claim expired) RETURNING` per table sets a
 * fresh claim token and timestamp, so two concurrent calls can never select the
 * same recipient. Successes set the sent timestamp and are written to `email_log`
 * with a stable dedupe key; failures clear the claim and stay "waiting".
 *
 * Crash recovery is at-least-once, not exactly-once: if the process dies after the
 * provider accepted an email but before the sent timestamp is stored, the claim
 * expires after {@link CLAIM_LEASE_MS} and a later call sends again. The batch
 * idempotency key (derived from the recipients' dedupe keys) lets Resend drop an
 * identical retry within its idempotency window, which narrows but cannot close
 * that gap.
 */
export const CLAIM_LEASE_MS = 10 * 60 * 1000;
const KIND = 'photos_ready';

const sha = (value: string): string => createHash('sha256').update(value).digest('hex');

/** Stable per logical email: a new address (SYS-4) is a new email. */
const guestDedupeKey = (guestId: string, email: string) =>
  `${KIND}:guest:${guestId}:${sha(email.toLowerCase()).slice(0, 16)}`;
const subscriberDedupeKey = (subscriberId: string) => `${KIND}:subscriber:${subscriberId}`;

const ownedEvent = async (profileId: string, eventId: string): Promise<EventRow> => {
  const [event] = await getDb()
    .select()
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.ownerId, profileId)))
    .limit(1);
  if (!event) throw new ApiProblem(404, 'weddingNotFound');
  return event;
};

const guestLink = (token: string) => `${env.appUrl()}/i/${encodeURIComponent(token)}/galerija`;
const qrGalleryLink = (slug: string) => `${env.appUrl()}/w/${encodeURIComponent(slug)}/galerija`;

export type NotificationSummary = {
  galleryOpen: boolean;
  viaQr: boolean;
  /** Recipients the next send would email (waiting and not currently claimed). */
  toSend: number;
  guestsPending: number;
  subscribersPending: number;
  /** QR addresses that stay waiting because the gallery is not shown via the QR link. */
  subscribersBlocked: number;
  alreadySent: number;
  guestsWithoutEmail: number;
  /** Preview of one email (UC-43 step 3), or null when nobody is waiting. */
  sample: { to: string; subject: string; intro: string; button: string; link: string; signature: string } | null;
};

/** `GET /weddings/:id/photo-notifications`: the numbers and preview for the dialog. */
export const notificationSummary = async (profileId: string, eventId: string): Promise<NotificationSummary> => {
  const event = await ownedEvent(profileId, eventId);
  const db = getDb();
  const viaQr = Boolean(event.settings.galleryViaQr);
  const [guestRows, subscriberRows] = await Promise.all([
    db
      .select({
        id: guests.id,
        name: guests.name,
        token: guests.token,
        notifyEmail: guests.notifyEmail,
        notifyLocale: guests.notifyLocale,
        notifySentAt: guests.notifySentAt,
      })
      .from(guests)
      .where(eq(guests.eventId, event.id)),
    db.select().from(photoSubscribers).where(eq(photoSubscribers.eventId, event.id)),
  ]);
  const guestsPending = guestRows.filter((guest) => guest.notifyEmail && !guest.notifySentAt);
  const subscribersWaiting = subscriberRows.filter((subscriber) => !subscriber.sentAt);
  const subscribersPending = viaQr ? subscribersWaiting : [];

  const first = guestsPending[0];
  const firstSubscriber = subscribersPending[0];
  let sample: NotificationSummary['sample'] = null;
  if (first || firstSubscriber) {
    const locale = parseLanguage(first ? first.notifyLocale : firstSubscriber?.locale) as Language;
    const input = {
      locale,
      eventType: event.type,
      partner1: event.partner1,
      partner2: event.partner2,
      name: first ? first.name : (firstSubscriber?.name ?? ''),
      link: first ? guestLink(first.token) : qrGalleryLink(event.slug),
    };
    const copy = photosReadyCopy(input);
    sample = {
      to: first ? first.notifyEmail : (firstSubscriber?.email ?? ''),
      subject: copy.subject,
      intro: copy.intro,
      button: copy.button,
      link: input.link,
      signature: copy.signature,
    };
  }

  return {
    galleryOpen: isGalleryOpen(event),
    viaQr,
    toSend: guestsPending.length + subscribersPending.length,
    guestsPending: guestsPending.length,
    subscribersPending: subscribersPending.length,
    subscribersBlocked: viaQr ? 0 : subscribersWaiting.length,
    alreadySent:
      guestRows.filter((guest) => guest.notifySentAt).length +
      subscriberRows.filter((subscriber) => subscriber.sentAt).length,
    guestsWithoutEmail: guestRows.filter((guest) => !guest.notifyEmail).length,
    sample,
  };
};

export type NotificationResult = {
  sent: number;
  failed: number;
  sentAt: string;
  guestIds: string[];
  subscriberIds: string[];
};

type Pending = {
  kind: 'guest' | 'subscriber';
  id: string;
  dedupeKey: string;
  locale: Language;
  message: EmailMessage;
};

/**
 * `POST /weddings/:id/photo-notifications` (UC-43): claims, renders and sends.
 * `409 galleryClosed` while guests cannot see the gallery.
 */
export const sendPhotoNotifications = async (
  profileId: string,
  eventId: string,
  now: Date = new Date(),
): Promise<NotificationResult> => {
  const event = await ownedEvent(profileId, eventId);
  if (event.purgedAt) throw new ApiProblem(409, 'eventArchived');
  if (!isGalleryOpen(event, now)) throw new ApiProblem(409, 'galleryClosed');

  const db = getDb();
  const token = randomUUID();
  const leaseExpired = new Date(now.getTime() - CLAIM_LEASE_MS);

  const claimedGuests = await db
    .update(guests)
    .set({ notifyClaimedAt: now, notifyClaimToken: token })
    .where(
      and(
        eq(guests.eventId, event.id),
        ne(guests.notifyEmail, ''),
        isNull(guests.notifySentAt),
        or(isNull(guests.notifyClaimedAt), lt(guests.notifyClaimedAt, leaseExpired)),
      ),
    )
    .returning();

  const claimedSubscribers = event.settings.galleryViaQr
    ? await db
        .update(photoSubscribers)
        .set({ claimedAt: now, claimToken: token })
        .where(
          and(
            eq(photoSubscribers.eventId, event.id),
            isNull(photoSubscribers.sentAt),
            or(isNull(photoSubscribers.claimedAt), lt(photoSubscribers.claimedAt, leaseExpired)),
          ),
        )
        .returning()
    : [];

  const pending: Pending[] = [];
  try {
    for (const guest of claimedGuests) {
      const locale = parseLanguage(guest.notifyLocale) as Language;
      const dedupeKey = guestDedupeKey(guest.id, guest.notifyEmail);
      const content = await renderPhotosReady({
        locale,
        eventType: event.type,
        partner1: event.partner1,
        partner2: event.partner2,
        name: guest.name,
        link: guestLink(guest.token),
      });
      pending.push({
        kind: 'guest',
        id: guest.id,
        dedupeKey,
        locale,
        message: { to: guest.notifyEmail, kind: KIND, idempotencyKey: dedupeKey, ...content },
      });
    }
    for (const subscriber of claimedSubscribers) {
      const locale = parseLanguage(subscriber.locale) as Language;
      const dedupeKey = subscriberDedupeKey(subscriber.id);
      const content = await renderPhotosReady({
        locale,
        eventType: event.type,
        partner1: event.partner1,
        partner2: event.partner2,
        name: subscriber.name,
        link: qrGalleryLink(event.slug),
      });
      pending.push({
        kind: 'subscriber',
        id: subscriber.id,
        dedupeKey,
        locale,
        message: { to: subscriber.email, kind: KIND, idempotencyKey: dedupeKey, ...content },
      });
    }
  } catch (error) {
    await releaseClaims(token);
    throw error;
  }

  const batchKey = `${KIND}:${sha(
    pending
      .map((entry) => entry.dedupeKey)
      .sort()
      .join('|'),
  ).slice(0, 32)}`;
  const results = pending.length
    ? await emailSender().sendBatch(
        pending.map((entry) => entry.message),
        batchKey,
      )
    : [];
  const sentAt = new Date();
  const succeeded = pending.filter((_, index) => results[index]?.ok);
  const failed = pending.filter((_, index) => !results[index]?.ok);

  await db.transaction(async (tx) => {
    const guestIds = succeeded.filter((entry) => entry.kind === 'guest').map((entry) => entry.id);
    const subscriberIds = succeeded.filter((entry) => entry.kind === 'subscriber').map((entry) => entry.id);
    // Only rows still holding this run's claim are marked (a lease can have expired).
    if (guestIds.length) {
      await tx
        .update(guests)
        .set({ notifySentAt: sentAt, notifyClaimedAt: null, notifyClaimToken: null })
        .where(and(inArray(guests.id, guestIds), eq(guests.notifyClaimToken, token)));
    }
    if (subscriberIds.length) {
      await tx
        .update(photoSubscribers)
        .set({ sentAt, claimedAt: null, claimToken: null })
        .where(and(inArray(photoSubscribers.id, subscriberIds), eq(photoSubscribers.claimToken, token)));
    }
    if (pending.length) {
      await tx
        .insert(emailLog)
        .values(
          pending.map((entry, index) => {
            const result = results[index];
            return {
              eventId: event.id,
              kind: KIND,
              toEmail: entry.message.to,
              locale: entry.locale,
              status: result?.ok ? ('sent' as const) : ('failed' as const),
              providerId: result?.ok ? result.providerId : null,
              error: result && !result.ok ? result.error.slice(0, 500) : null,
              // Only successes carry the dedupe key; failures can be retried and logged again.
              dedupeKey: result?.ok ? entry.dedupeKey : null,
            };
          }),
        )
        .onConflictDoNothing({ target: emailLog.dedupeKey });
    }
  });
  // Failures stay "waiting": release their claims for the next attempt.
  await releaseClaims(token);

  emailsSentTotal.inc({ kind: KIND, outcome: 'sent' }, succeeded.length);
  emailsSentTotal.inc({ kind: KIND, outcome: 'failed' }, failed.length);

  return {
    sent: succeeded.length,
    failed: failed.length,
    sentAt: sentAt.toISOString(),
    guestIds: succeeded.filter((entry) => entry.kind === 'guest').map((entry) => entry.id),
    subscriberIds: succeeded.filter((entry) => entry.kind === 'subscriber').map((entry) => entry.id),
  };
};

/** Clears whatever this run still holds (failed or unsent recipients). */
const releaseClaims = async (token: string): Promise<void> => {
  const db = getDb();
  await db
    .update(guests)
    .set({ notifyClaimedAt: null, notifyClaimToken: null })
    .where(and(eq(guests.notifyClaimToken, token), isNull(guests.notifySentAt)));
  await db
    .update(photoSubscribers)
    .set({ claimedAt: null, claimToken: null })
    .where(and(eq(photoSubscribers.claimToken, token), isNull(photoSubscribers.sentAt)));
};
