import { and, eq, gt, inArray, isNull, lt, lte } from 'drizzle-orm';

import type { Language } from '@uspomena/shared';

import { getDb } from '../db/client.ts';
import { emailLog, events, guests, photoSubscribers, photos, profiles, rateLimits } from '../db/schema.ts';
import { renderPurgeWarning } from '../emails/purge-warning.ts';
import { env } from '../env.ts';
import type { Logger } from 'pino';

import { getLogger } from '../logger.ts';
import { cronJobDurationSeconds, cronRunsTotal, emailsSentTotal } from '../metrics.ts';
import { emailSender } from './email.ts';
import { deleteObjects } from './storage.ts';

/**
 * The daily job (`/api/cron/daily`, SPEC §6.5, lean scope). Every step is
 * idempotent and uses the injected `now`, so it can run several times a day and be
 * tested with any date:
 *
 * 1. **SYS-10** one warning email 30 days before `purge_at` (claimed by setting
 *    `purge_warned_30_at` first; reset if the email fails, retried next run);
 * 2. **SYS-9** purge on/after `purge_at`: Storage files, photos, guests, QR
 *    subscribers and email log rows go, `purged_at` is set, the account, event and
 *    invitation stay (archived);
 * 3. **SYS-11** `uploading` photos older than 24 h (row and object);
 * 4. expired `rate_limits` windows.
 */
const DAY_MS = 86_400_000;
const WARNING_DAYS = 30;
const STALE_UPLOAD_MS = DAY_MS;
/** Rate-limit windows are at most 10 minutes; anything older than a day is dead. */
const RATE_LIMIT_KEEP_MS = DAY_MS;

export type CronSummary = {
  now: string;
  warned: number;
  warningFailed: number;
  purged: number;
  staleUploads: number;
  rateLimitRows: number;
};

const INTL: Record<Language, string> = { sr: 'sr-Latn-RS', en: 'en-GB', ru: 'ru-RU' };

/** The deletion date as the organizer sees it: a calendar date in Europe/Belgrade. */
const deletionDate = (purgeAt: Date, locale: Language): string =>
  purgeAt.toLocaleDateString(INTL[locale] ?? INTL.sr, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Belgrade',
  });

/** Runs one cron job with its duration/outcome metrics; a failure is logged and rethrown. */
export const timed = async <T>(job: string, run: () => Promise<T>, log: Logger = getLogger()): Promise<T> => {
  const stop = cronJobDurationSeconds.startTimer({ job });
  try {
    const result = await run();
    cronRunsTotal.inc({ job, outcome: 'ok' });
    return result;
  } catch (error) {
    cronRunsTotal.inc({ job, outcome: 'error' });
    log.error({ job, err: error instanceof Error ? error.message : String(error) }, 'cron job failed');
    throw error;
  } finally {
    stop();
  }
};

/** SYS-10: claim, send, release on failure. */
export const sendPurgeWarnings = async (now: Date): Promise<{ warned: number; failed: number }> => {
  const db = getDb();
  const horizon = new Date(now.getTime() + WARNING_DAYS * DAY_MS);
  const claimed = await db
    .update(events)
    .set({ purgeWarned30At: now })
    .where(
      and(
        isNull(events.purgedAt),
        isNull(events.purgeWarned30At),
        gt(events.purgeAt, now),
        lte(events.purgeAt, horizon),
      ),
    )
    .returning();
  if (!claimed.length) return { warned: 0, failed: 0 };

  const owners = await db
    .select({ id: profiles.id, email: profiles.email, locale: profiles.locale, active: profiles.active })
    .from(profiles)
    .where(
      inArray(
        profiles.id,
        claimed.map((event) => event.ownerId),
      ),
    );
  const ownerById = new Map(owners.map((owner) => [owner.id, owner]));

  let warned = 0;
  let failed = 0;
  for (const event of claimed) {
    const owner = ownerById.get(event.ownerId);
    const locale = (owner?.locale ?? 'sr') as Language;
    const names = event.type === 'wedding' && event.partner2 ? `${event.partner1} & ${event.partner2}` : event.partner1;
    try {
      if (!owner?.email) throw new Error('The event has no owner email.');
      const content = await renderPurgeWarning({
        locale,
        names,
        retentionMonths: event.retentionMonths,
        date: deletionDate(event.purgeAt, locale),
        link: `${env.appUrl()}/app/fotografije`,
      });
      const dedupeKey = `purge_warning_30:${event.id}:${event.purgeAt.toISOString()}`;
      const { providerId } = await emailSender().send({
        to: owner.email,
        kind: 'purge_warning_30',
        idempotencyKey: dedupeKey,
        ...content,
      });
      await db
        .insert(emailLog)
        .values({
          eventId: event.id,
          profileId: owner.id,
          kind: 'purge_warning_30',
          toEmail: owner.email,
          locale,
          providerId,
          status: 'sent',
          dedupeKey,
        })
        .onConflictDoNothing({ target: emailLog.dedupeKey });
      emailsSentTotal.inc({ kind: 'purge_warning_30', outcome: 'sent' });
      warned += 1;
    } catch (error) {
      // Not sent: release the claim so the next run tries again.
      await db.update(events).set({ purgeWarned30At: null }).where(eq(events.id, event.id));
      await db.insert(emailLog).values({
        eventId: event.id,
        profileId: owner?.id ?? null,
        kind: 'purge_warning_30',
        toEmail: owner?.email ?? '',
        locale,
        status: 'failed',
        error: (error instanceof Error ? error.message : String(error)).slice(0, 500),
      });
      emailsSentTotal.inc({ kind: 'purge_warning_30', outcome: 'failed' });
      failed += 1;
    }
  }
  return { warned, failed };
};

/** SYS-9: files first (a Storage failure leaves the event for the next run), then rows. */
export const purgeDueEvents = async (now: Date): Promise<number> => {
  const db = getDb();
  const due = await db
    .select({ id: events.id })
    .from(events)
    .where(and(isNull(events.purgedAt), lte(events.purgeAt, now)));
  let purged = 0;
  for (const { id } of due) {
    const rows = await db
      .select({ original: photos.originalPath, web: photos.webPath, thumb: photos.thumbPath })
      .from(photos)
      .where(eq(photos.eventId, id));
    await deleteObjects(
      rows.flatMap((row) => [row.original, row.web, row.thumb]).filter((path): path is string => Boolean(path)),
    );
    await db.transaction(async (tx) => {
      await tx.delete(photos).where(eq(photos.eventId, id));
      await tx.delete(guests).where(eq(guests.eventId, id));
      await tx.delete(photoSubscribers).where(eq(photoSubscribers.eventId, id));
      await tx.delete(emailLog).where(eq(emailLog.eventId, id));
      await tx
        .update(events)
        .set({ purgedAt: now, updatedAt: now })
        .where(and(eq(events.id, id), isNull(events.purgedAt)));
    });
    purged += 1;
  }
  return purged;
};

/** SYS-11: unfinished uploads older than 24 h (also releases their storage reservation). */
export const removeStaleUploads = async (now: Date): Promise<number> => {
  const db = getDb();
  const stale = await db
    .select({ id: photos.id, original: photos.originalPath })
    .from(photos)
    .where(and(eq(photos.status, 'uploading'), lt(photos.createdAt, new Date(now.getTime() - STALE_UPLOAD_MS))));
  if (!stale.length) return 0;
  await deleteObjects(stale.map((row) => row.original).filter((path): path is string => Boolean(path)));
  await db.delete(photos).where(
    and(
      inArray(
        photos.id,
        stale.map((row) => row.id),
      ),
      eq(photos.status, 'uploading'),
    ),
  );
  return stale.length;
};

export const cleanRateLimits = async (now: Date): Promise<number> => {
  const removed = await getDb()
    .delete(rateLimits)
    .where(lt(rateLimits.windowStart, new Date(now.getTime() - RATE_LIMIT_KEEP_MS)))
    .returning({ key: rateLimits.key });
  return removed.length;
};

/** `log` is the request's child logger, so cron records carry its requestId/traceId. */
export const runDailyCron = async (now: Date = new Date(), log: Logger = getLogger()): Promise<CronSummary> => {
  // Warnings run before the purge so an event due today is never warned afterwards.
  const warning = await timed('warn', () => sendPurgeWarnings(now), log);
  const purged = await timed('purge', () => purgeDueEvents(now), log);
  const staleUploads = await timed('stale_uploads', () => removeStaleUploads(now), log);
  const rateLimitRows = await timed('rate_limits', () => cleanRateLimits(now), log);
  const summary = {
    now: now.toISOString(),
    warned: warning.warned,
    warningFailed: warning.failed,
    purged,
    staleUploads,
    rateLimitRows,
  };
  log.info({ cron: 'daily', ...summary }, 'cron daily finished');
  return summary;
};
