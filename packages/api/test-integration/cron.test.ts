import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { app } from '../src/app.ts';
import { closeDb, getDb } from '../src/db/client.ts';
import { emailLog, events, guests, photoSubscribers, photos, profiles, rateLimits } from '../src/db/schema.ts';
import { createLogger, resetLoggerForTests } from '../src/logger.ts';
import { registry } from '../src/metrics.ts';
import { timed } from '../src/services/cron.ts';
import { recordingEmailSender, setEmailSenderForTests } from '../src/services/email.ts';

/**
 * Daily cron (SYS-9, SYS-10 lean, SYS-11, rate limits) against the real local
 * database and Storage, with injected time and the email test double. Each test
 * moves its own event's `purge_at` relative to the injected `now`, so other data is
 * not affected.
 */
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const adminHeaders = { apikey: serviceKey, authorization: `Bearer ${serviceKey}`, 'content-type': 'application/json' };
const password = 'integration-123';
const created: string[] = [];
const uploaded: string[] = [];
const unique = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}@uspomena.test`;

const createUser = async (email: string): Promise<string> => {
  const response = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { locale: 'sr' } }),
  });
  const user = (await response.json()) as { id: string };
  created.push(user.id);
  return user.id;
};

const signIn = async (email: string): Promise<string> => {
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: publishableKey || serviceKey, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return ((await response.json()) as { access_token?: string }).access_token ?? '';
};

const call = (path: string, method: string, body?: unknown, token?: string) =>
  app.request(path, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
      'x-real-ip': `198.20.${Math.floor(Math.random() * 200) + 1}.${Math.floor(Math.random() * 200) + 20}`,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

type Organizer = { token: string; eventId: string; guestToken: string; slug: string };

const setup = async (): Promise<Organizer> => {
  const email = unique('cron');
  await createUser(email);
  const token = await signIn(email);
  const onboarding = await call(
    '/api/onboarding',
    'POST',
    {
      type: 'wedding',
      partner1: 'Ana',
      partner2: 'Marko',
      date: '2027-06-12',
      phone: '064 123 4567',
    },
    token,
  );
  const wedding = (await onboarding.json()).wedding as { id: string; slug: string };
  const guestResponse = await call(`/api/weddings/${wedding.id}/guests`, 'POST', { name: 'Jelena' }, token);
  const guest = (await guestResponse.json()).guest as { token: string };
  return { token, eventId: wedding.id, guestToken: guest.token, slug: wedding.slug };
};

const uploadOne = async (
  guestToken: string,
  senderName = 'Jelena',
): Promise<{ id: string; paths: string[]; buffer: Buffer }> => {
  const buffer = await sharp({
    create: { width: 300, height: 200, channels: 3, background: { r: Math.floor(Math.random() * 255), g: 80, b: 160 } },
  })
    .jpeg()
    .toBuffer();
  const ticket = (
    await (
      await call(`/api/public/invitations/${guestToken}/uploads`, 'POST', {
        category: 'wedding',
        senderName,
        files: [{ name: 'a.jpg', type: 'image/jpeg', size: buffer.byteLength }],
      })
    ).json()
  ).uploads[0] as { photoId: string; uploadUrl: string; uploadKey: string };

  const put = await fetch(ticket.uploadUrl, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: buffer });
  expect(put.ok).toBe(true);
  const completed = await call(`/api/public/uploads/${ticket.photoId}/complete`, 'POST', {
    uploadKey: ticket.uploadKey,
  });
  expect(completed.status).toBe(200);

  const [row] = await getDb().select().from(photos).where(eq(photos.id, ticket.photoId));
  const paths = [row?.originalPath, row?.webPath, row?.thumbPath].filter((path): path is string => Boolean(path));
  uploaded.push(...paths);
  return { id: ticket.photoId, paths, buffer };
};

afterAll(async () => {
  const db = getDb();
  if (uploaded.length > 0) {
    await fetch(`${supabaseUrl}/storage/v1/object/photos`, {
      method: 'DELETE',
      headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ prefixes: uploaded }),
    });
  }
  for (const id of created) {
    await db.delete(profiles).where(eq(profiles.id, id));
    await fetch(`${supabaseUrl}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: adminHeaders });
  }
  await closeDb();
});

const DAY = 86_400_000;
const SECRET = 'cron-test-secret';
beforeAll(() => {
  process.env.CRON_SECRET = SECRET;
});
afterEach(() => setEmailSenderForTests(null));

const cron = (now: Date, secret = SECRET, method = 'POST') =>
  app.request(`/api/cron/daily?now=${encodeURIComponent(now.toISOString())}`, {
    method,
    headers: secret ? { authorization: `Bearer ${secret}` } : {},
  });

const eventOf = async (owner: Organizer) => {
  const [event] = await getDb().select().from(events).where(eq(events.id, owner.eventId));
  if (!event) throw new Error('missing event');
  return event;
};

const objectExists = async (path: string): Promise<boolean> =>
  (
    await fetch(`${supabaseUrl}/storage/v1/object/photos/${path}`, {
      method: 'HEAD',
      headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}` },
    })
  ).ok;

describe('/api/cron/daily', () => {
  it('requires the cron secret (GET for Vercel Cron, POST for manual runs)', async () => {
    expect((await cron(new Date(), '')).status).toBe(401);
    expect((await cron(new Date(), 'wrong-secret')).status).toBe(401);
    expect((await cron(new Date(), SECRET, 'GET')).status).toBe(200);
    const bad = await app.request('/api/cron/daily?now=not-a-date', {
      method: 'POST',
      headers: { authorization: `Bearer ${SECRET}` },
    });
    expect(bad.status).toBe(422);
  });

  it('warns the organizer once, 30 days before the deletion, in their language (SYS-10)', async () => {
    const sender = recordingEmailSender();
    setEmailSenderForTests(sender);
    const owner = await setup();
    const now = new Date();
    const purgeAt = new Date(now.getTime() + 20 * DAY);
    await getDb().update(events).set({ purgeAt }).where(eq(events.id, owner.eventId));
    const ownerEmail = (
      await getDb()
        .select()
        .from(profiles)
        .where(eq(profiles.id, (await eventOf(owner)).ownerId))
    )[0]?.email;

    const first = await (await cron(now)).json();
    expect(first.warned).toBeGreaterThanOrEqual(1);
    const mine = sender.sent.filter((message) => message.to === ownerEmail);
    expect(mine).toHaveLength(1);
    expect(mine[0]?.subject).toMatch(/^Fotografije sa vašeg događaja se brišu \d+\. \S+ \d{4}\.$/);
    expect(mine[0]?.text).toContain('/app/fotografije');
    expect((await eventOf(owner)).purgeWarned30At?.toISOString()).toBe(now.toISOString());
    const logs = await getDb().select().from(emailLog).where(eq(emailLog.eventId, owner.eventId));
    expect(logs.map((log) => [log.kind, log.status])).toEqual([['purge_warning_30', 'sent']]);

    // Idempotent: a second run the same day sends nothing new.
    await cron(new Date(now.getTime() + 60_000));
    expect(sender.sent.filter((message) => message.to === ownerEmail)).toHaveLength(1);
  });

  it('releases the warning when the email fails, so the next run retries', async () => {
    const owner = await setup();
    const ownerEmail = (
      await getDb()
        .select()
        .from(profiles)
        .where(eq(profiles.id, (await eventOf(owner)).ownerId))
    )[0]?.email;
    setEmailSenderForTests(
      recordingEmailSender({ failFor: (message) => (message.to === ownerEmail ? 'SMTP down' : null) }),
    );
    const now = new Date();
    await getDb()
      .update(events)
      .set({ purgeAt: new Date(now.getTime() + 10 * DAY) })
      .where(eq(events.id, owner.eventId));

    const summary = await (await cron(now)).json();
    expect(summary.warningFailed).toBeGreaterThanOrEqual(1);
    expect((await eventOf(owner)).purgeWarned30At).toBeNull();
    const failed = await getDb().select().from(emailLog).where(eq(emailLog.eventId, owner.eventId));
    expect(failed.map((log) => [log.status, log.error])).toEqual([['failed', 'SMTP down']]);
  });

  it('purges files and data on/after purge_at, keeps the account and event, and is idempotent (SYS-9)', async () => {
    setEmailSenderForTests(recordingEmailSender());
    const owner = await setup();
    const photo = await uploadOne(owner.guestToken);
    await call(`/api/public/weddings/${(await eventOf(owner)).slug}/notify`, 'POST', { email: unique('cron-sub') });
    const now = new Date();
    await getDb()
      .update(events)
      .set({ purgeAt: new Date(now.getTime() - 60_000) })
      .where(eq(events.id, owner.eventId));
    for (const path of photo.paths) expect(await objectExists(path)).toBe(true);

    const summary = await (await cron(now)).json();
    expect(summary.purged).toBeGreaterThanOrEqual(1);
    for (const path of photo.paths) expect(await objectExists(path)).toBe(false);
    expect(await getDb().select().from(photos).where(eq(photos.eventId, owner.eventId))).toHaveLength(0);
    expect(await getDb().select().from(guests).where(eq(guests.eventId, owner.eventId))).toHaveLength(0);
    expect(
      await getDb().select().from(photoSubscribers).where(eq(photoSubscribers.eventId, owner.eventId)),
    ).toHaveLength(0);
    const event = await eventOf(owner);
    expect(event.purgedAt?.toISOString()).toBe(now.toISOString());
    expect(event.partner1).toBe('Ana');

    // A second run neither fails nor changes purged_at.
    await cron(new Date(now.getTime() + DAY));
    expect((await eventOf(owner)).purgedAt?.toISOString()).toBe(now.toISOString());
  });

  it('archives the event: QR pages report it, and nothing new can be added (SYS-9)', async () => {
    setEmailSenderForTests(recordingEmailSender());
    const owner = await setup();
    const slug = (await eventOf(owner)).slug;
    await call(`/api/weddings/${owner.eventId}`, 'PATCH', { settings: { galleryOpen: 'now' } }, owner.token);
    await getDb()
      .update(events)
      .set({ purgeAt: new Date(Date.now() - 60_000) })
      .where(eq(events.id, owner.eventId));
    await cron(new Date());

    const wedding = (await (await call(`/api/public/weddings/${slug}`, 'GET')).json()).wedding;
    expect(wedding).toMatchObject({ archived: true, gallery: { open: false } });
    const gallery = (await (await call(`/api/public/weddings/${slug}/gallery`, 'GET')).json()).gallery;
    expect(gallery).toMatchObject({ archived: true, open: false, photos: [] });
    // The personal link's guest row is gone (SYS-9), so it is simply not found.
    expect((await call(`/api/public/invitations/${owner.guestToken}`, 'GET')).status).toBe(404);

    const blocked = [
      await call(`/api/public/weddings/${slug}/uploads`, 'POST', {
        files: [{ name: 'a.jpg', type: 'image/jpeg', size: 10 }],
      }),
      await call(`/api/public/weddings/${slug}/notify`, 'POST', { email: unique('late') }),
      await call(`/api/weddings/${owner.eventId}/guests`, 'POST', { name: 'Kasni gost' }, owner.token),
      await call(`/api/weddings/${owner.eventId}/guests/import`, 'POST', { guests: [{ name: 'X' }] }, owner.token),
      await call(`/api/weddings/${owner.eventId}/photo-notifications`, 'POST', undefined, owner.token),
    ];
    for (const response of blocked) {
      expect(response.status).toBe(409);
      expect((await response.json()).code).toBe('eventArchived');
    }
  });

  it('follows a later event date: the old deletion time no longer purges (recalculation)', async () => {
    setEmailSenderForTests(recordingEmailSender());
    const owner = await setup();
    // A date 4 months ago → purge_at about a month ago with the 3-month default.
    const past = new Date(Date.now() - 120 * DAY).toISOString().slice(0, 10);
    await call(`/api/weddings/${owner.eventId}`, 'PATCH', { date: past }, owner.token);
    const before = await eventOf(owner);
    expect(before.purgeAt.getTime()).toBeLessThan(Date.now());

    // The organizer moves the event a year ahead before the cron runs.
    const future = new Date(Date.now() + 365 * DAY).toISOString().slice(0, 10);
    await call(`/api/weddings/${owner.eventId}`, 'PATCH', { date: future }, owner.token);
    await cron(new Date());
    const after = await eventOf(owner);
    expect(after.purgedAt).toBeNull();
    expect(after.purgeAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('removes unfinished uploads older than 24 h and expired rate-limit windows (SYS-11)', async () => {
    setEmailSenderForTests(recordingEmailSender());
    const owner = await setup();
    const tickets = (
      await (
        await call(`/api/public/invitations/${owner.guestToken}/uploads`, 'POST', {
          files: [
            { name: 'old.jpg', type: 'image/jpeg', size: 10 },
            { name: 'new.jpg', type: 'image/jpeg', size: 10 },
          ],
        })
      ).json()
    ).uploads as { photoId: string; uploadUrl: string }[];
    const [old, fresh] = tickets as [(typeof tickets)[0], (typeof tickets)[0]];
    await fetch(old.uploadUrl, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: Buffer.from('half') });
    const [oldRow] = await getDb().select().from(photos).where(eq(photos.id, old.photoId));
    await getDb()
      .update(photos)
      .set({ createdAt: new Date(Date.now() - 2 * DAY) })
      .where(eq(photos.id, old.photoId));
    await getDb()
      .insert(rateLimits)
      .values({ key: `cron-test-${Date.now()}`, windowStart: new Date(Date.now() - 3 * DAY), count: 1 });

    const summary = await (await cron(new Date())).json();
    expect(summary.staleUploads).toBeGreaterThanOrEqual(1);
    expect(summary.rateLimitRows).toBeGreaterThanOrEqual(1);
    expect(await getDb().select().from(photos).where(eq(photos.id, old.photoId))).toHaveLength(0);
    expect(await objectExists(oldRow?.originalPath ?? '')).toBe(false);
    expect(await getDb().select().from(photos).where(eq(photos.id, fresh.photoId))).toHaveLength(1);
  });

  it('counts job runs in metrics', async () => {
    setEmailSenderForTests(recordingEmailSender());
    await cron(new Date());
    const text = await registry.metrics();
    for (const job of ['warn', 'purge', 'stale_uploads', 'rate_limits']) {
      expect(text).toMatch(new RegExp(`cron_runs_total\\{job="${job}",outcome="ok"\\} \\d+`));
    }
    expect(text).toContain('cron_job_duration_seconds_bucket');
  });

  it('logs the run with the request correlation IDs and counts a failed job (metrics + logs)', async () => {
    setEmailSenderForTests(recordingEmailSender());
    const lines: Record<string, unknown>[] = [];
    const sink = { write: (line: string) => void lines.push(JSON.parse(line) as Record<string, unknown>) };
    // Test runs set LOG_LEVEL=silent; this capturing logger records info and above.
    const capture = () => Object.assign(createLogger(sink), { level: 'info' });
    resetLoggerForTests(capture());
    try {
      const response = await cron(new Date());
      expect(response.status).toBe(200);
      const finished = lines.find((line) => line.msg === 'cron daily finished');
      expect(finished).toMatchObject({
        requestId: response.headers.get('x-request-id'),
        traceId: response.headers.get('x-trace-id'),
        cron: 'daily',
      });

      const log = capture().child({ requestId: 'req-cron-fail' });
      await expect(timed('purge', () => Promise.reject(new Error('storage down')), log)).rejects.toThrow(
        'storage down',
      );
      expect(lines.find((line) => line.msg === 'cron job failed')).toMatchObject({
        job: 'purge',
        err: 'storage down',
        requestId: 'req-cron-fail',
      });
      expect(await registry.metrics()).toMatch(/cron_runs_total\{job="purge",outcome="error"\} [1-9]/);
    } finally {
      resetLoggerForTests();
    }
  });
});
