import { eq } from 'drizzle-orm';
import { afterAll, afterEach, describe, expect, it } from 'vitest';

import { app } from '../src/app.ts';
import { closeDb, getDb } from '../src/db/client.ts';
import { emailLog, guests, photoSubscribers, profiles } from '../src/db/schema.ts';
import { registry } from '../src/metrics.ts';
import {
  recordingEmailSender,
  setEmailSenderForTests,
  type EmailMessage,
  type EmailSender,
} from '../src/services/email.ts';

/**
 * "Photos are ready" notifications (UC-43, UC-45, SYS-4, SPEC §6.4) against the
 * real local database, with the email test double at the `EmailSender` boundary:
 * gallery rules, recipients/locales/links, no double sending, SYS-4 reset, QR
 * subscribers, failures, concurrent claims, expired leases, authorization, metrics.
 */
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const adminHeaders = { apikey: serviceKey, authorization: `Bearer ${serviceKey}`, 'content-type': 'application/json' };
const password = 'integration-123';
const created: string[] = [];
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

/** A unique trusted IP per request, so public buckets never overflow across runs. */
let ipCounter = 0;
const randomIp = (): string => {
  ipCounter += 1;
  return `198.18.${Math.floor(Math.random() * 200) + 1}.${(ipCounter % 200) + 20}`;
};

const call = (path: string, method: string, body?: unknown, token?: string, headers: Record<string, string> = {}) =>
  app.request(path, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
      'x-real-ip': randomIp(),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

type Setup = { token: string; eventId: string; slug: string };

const setup = async (settings: Record<string, unknown> = { galleryOpen: 'now' }): Promise<Setup> => {
  const email = unique('notify');
  await createUser(email);
  const token = await signIn(email);
  const onboarding = await call(
    '/api/onboarding',
    'POST',
    { type: 'wedding', partner1: 'Ana', partner2: 'Marko', date: '2027-06-12', phone: '064 123 4567' },
    token,
  );
  const wedding = (await onboarding.json()).wedding as { id: string; slug: string };
  await call(`/api/weddings/${wedding.id}`, 'PATCH', { settings }, token);
  return { token, eventId: wedding.id, slug: wedding.slug };
};

/** A guest who left an email for the photos in the given language (UC-61/UC-68). */
const guestWithEmail = async (owner: Setup, name: string, email: string, language = 'sr') => {
  const guest = (await (await call(`/api/weddings/${owner.eventId}/guests`, 'POST', { name }, owner.token)).json())
    .guest as { id: string; token: string };
  if (email) {
    const notify = await call(`/api/public/invitations/${guest.token}/notify`, 'POST', { email }, undefined, {
      'accept-language': language,
    });
    expect(notify.status).toBe(200);
  }
  return guest;
};

const subscribe = async (owner: Setup, email: string, name = '', language = 'sr') => {
  const response = await call(`/api/public/weddings/${owner.slug}/notify`, 'POST', { email, name }, undefined, {
    'accept-language': language,
  });
  expect(response.status).toBe(200);
};

const send = (owner: Setup) =>
  call(`/api/weddings/${owner.eventId}/photo-notifications`, 'POST', undefined, owner.token);
const summary = async (owner: Setup) =>
  (await (await call(`/api/weddings/${owner.eventId}/photo-notifications`, 'GET', undefined, owner.token)).json())
    .summary as Record<string, unknown>;

afterEach(() => setEmailSenderForTests(null));

afterAll(async () => {
  const db = getDb();
  for (const id of created) {
    await db.delete(profiles).where(eq(profiles.id, id));
    await fetch(`${supabaseUrl}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: adminHeaders });
  }
  await closeDb();
});

describe('POST /api/weddings/:id/photo-notifications', () => {
  it('answers 409 while the gallery is closed and sends nothing', async () => {
    const sender = recordingEmailSender();
    setEmailSenderForTests(sender);
    const owner = await setup({ galleryOpen: 'manual', galleryManualOpen: false });
    await guestWithEmail(owner, 'Jelena', unique('closed'));
    expect(await summary(owner)).toMatchObject({ galleryOpen: false, toSend: 1, guestsPending: 1 });

    const response = await send(owner);
    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe('galleryClosed');
    expect(sender.sent).toHaveLength(0);
  });

  it('emails each waiting guest and QR subscriber once, in their language, with the right link', async () => {
    const sender = recordingEmailSender();
    setEmailSenderForTests(sender);
    const owner = await setup();
    const jelena = await guestWithEmail(owner, 'Jelena', unique('jelena'), 'sr');
    const john = await guestWithEmail(owner, 'John', unique('john'), 'en');
    const olga = await guestWithEmail(owner, 'Ольга', unique('olga'), 'ru');
    await guestWithEmail(owner, 'Bez emaila', '');
    const qrEmail = unique('qr');
    await subscribe(owner, qrEmail, 'Kum Petar', 'sr');

    expect(await summary(owner)).toMatchObject({
      galleryOpen: true,
      viaQr: true,
      toSend: 4,
      guestsPending: 3,
      subscribersPending: 1,
      alreadySent: 0,
      guestsWithoutEmail: 1,
    });

    const response = await send(owner);
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      sent: number;
      failed: number;
      guestIds: string[];
      subscriberIds: string[];
    };
    expect(body).toMatchObject({ sent: 4, failed: 0 });
    expect(body.guestIds.sort()).toEqual([jelena.id, john.id, olga.id].sort());
    expect(body.subscriberIds).toHaveLength(1);

    const byName = (needle: string) => sender.sent.find((message) => message.text.includes(needle)) as EmailMessage;
    expect(byName('Jelena').subject).toBe('Slike sa venčanja Ana i Marko su spremne');
    expect(byName('Jelena').text).toContain(`/i/${jelena.token}/galerija`);
    expect(byName('John').subject).toBe('Photos from Ana & Marko’s wedding are ready');
    expect(byName('Ольга').subject).toBe('Фото со свадьбы Ana и Marko готовы');
    const qr = sender.sent.find((message) => message.to === qrEmail) as EmailMessage;
    expect(qr.text).toContain('Kum Petar');
    expect(qr.text).toContain(`/w/${owner.slug}/galerija`);
    expect(new Set(sender.sent.map((message) => message.idempotencyKey)).size).toBe(4);

    // UC-45: guests show "sent"; the log has one sent row per recipient with a dedupe key.
    const guestRows = await getDb().select().from(guests).where(eq(guests.eventId, owner.eventId));
    expect(guestRows.filter((guest) => guest.notifySentAt)).toHaveLength(3);
    expect(guestRows.every((guest) => guest.notifyClaimToken === null)).toBe(true);
    const logs = await getDb().select().from(emailLog).where(eq(emailLog.eventId, owner.eventId));
    expect(logs).toHaveLength(4);
    expect(logs.every((log) => log.status === 'sent' && log.dedupeKey?.startsWith('photos_ready:'))).toBe(true);
    expect(logs.find((log) => log.toEmail === qrEmail)?.locale).toBe('sr');

    // SYS-4: nobody gets it twice…
    const again = await (await send(owner)).json();
    expect(again).toMatchObject({ sent: 0, failed: 0 });
    expect(sender.sent).toHaveLength(4);
    expect(await summary(owner)).toMatchObject({ toSend: 0, alreadySent: 4 });

    // …until a guest leaves a new address, which makes them wait again.
    const newAddress = unique('jelena-new');
    await call(`/api/public/invitations/${jelena.token}/notify`, 'POST', { email: newAddress });
    const third = await (await send(owner)).json();
    expect(third).toMatchObject({ sent: 1, guestIds: [jelena.id] });
    expect(sender.sent.at(-1)?.to).toBe(newAddress);
  });

  it('keeps QR subscribers waiting when the gallery is not shown via the QR link', async () => {
    const sender = recordingEmailSender();
    setEmailSenderForTests(sender);
    const owner = await setup({ galleryOpen: 'now', galleryViaQr: false });
    await guestWithEmail(owner, 'Jelena', unique('viaqr-guest'));
    await subscribe(owner, unique('viaqr-sub')).catch(() => undefined);
    // QR subscribing itself is refused while the QR gallery is off; insert one directly.
    await getDb()
      .insert(photoSubscribers)
      .values({ eventId: owner.eventId, email: unique('viaqr-direct') });

    expect(await summary(owner)).toMatchObject({ toSend: 1, subscribersPending: 0, subscribersBlocked: 1 });
    const body = await (await send(owner)).json();
    expect(body).toMatchObject({ sent: 1, subscriberIds: [] });
    const subscriberRows = await getDb()
      .select()
      .from(photoSubscribers)
      .where(eq(photoSubscribers.eventId, owner.eventId));
    expect(subscriberRows.every((row) => row.sentAt === null && row.claimToken === null)).toBe(true);
  });

  it('reports failures, keeps those recipients waiting and logs them', async () => {
    const failing = unique('fails');
    setEmailSenderForTests(
      recordingEmailSender({ failFor: (message) => (message.to === failing ? 'Mailbox unavailable' : null) }),
    );
    const owner = await setup();
    await guestWithEmail(owner, 'OK', unique('ok'));
    const bad = await guestWithEmail(owner, 'Bad', failing);

    const body = await (await send(owner)).json();
    expect(body).toMatchObject({ sent: 1, failed: 1 });
    const [row] = await getDb().select().from(guests).where(eq(guests.id, bad.id));
    expect(row).toMatchObject({ notifySentAt: null, notifyClaimToken: null, notifyClaimedAt: null });
    const logs = await getDb().select().from(emailLog).where(eq(emailLog.eventId, owner.eventId));
    expect(logs.find((log) => log.toEmail === failing)).toMatchObject({
      status: 'failed',
      dedupeKey: null,
      error: 'Mailbox unavailable',
    });

    // A later attempt retries only the failed recipient.
    const retry = recordingEmailSender();
    setEmailSenderForTests(retry);
    expect(await (await send(owner)).json()).toMatchObject({ sent: 1, failed: 0, guestIds: [bad.id] });
    expect(retry.sent.map((message) => message.to)).toEqual([failing]);
  });

  it('never gives the same recipient to two concurrent calls', async () => {
    const recorded: string[] = [];
    const slow: EmailSender = {
      async send() {
        throw new Error('not used');
      },
      async sendBatch(messages) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        recorded.push(...messages.map((message) => message.to));
        return messages.map((_, index) => ({ ok: true as const, providerId: `p-${index}` }));
      },
    };
    setEmailSenderForTests(slow);
    const owner = await setup();
    const addresses: string[] = [];
    for (let index = 0; index < 8; index++) {
      const address = unique(`race-${index}`);
      addresses.push(address);
      await guestWithEmail(owner, `Gost ${index}`, address);
    }

    const [first, second] = await Promise.all([send(owner), send(owner)]);
    const a = (await first.json()) as { sent: number; guestIds: string[] };
    const b = (await second.json()) as { sent: number; guestIds: string[] };
    expect(a.sent + b.sent).toBe(8);
    expect(a.guestIds.filter((id) => b.guestIds.includes(id))).toEqual([]);
    expect(recorded.sort()).toEqual(addresses.sort());
  });

  it('re-claims a recipient whose earlier claim expired (crash recovery is at-least-once)', async () => {
    const sender = recordingEmailSender();
    setEmailSenderForTests(sender);
    const owner = await setup();
    const fresh = await guestWithEmail(owner, 'Svež', unique('fresh-claim'));
    const stale = await guestWithEmail(owner, 'Stari', unique('stale-claim'));
    // One recipient is held by a live claim from another call, one by a claim from a crashed call.
    await getDb()
      .update(guests)
      .set({ notifyClaimedAt: new Date(), notifyClaimToken: crypto.randomUUID() })
      .where(eq(guests.id, fresh.id));
    await getDb()
      .update(guests)
      .set({ notifyClaimedAt: new Date(Date.now() - 11 * 60 * 1000), notifyClaimToken: crypto.randomUUID() })
      .where(eq(guests.id, stale.id));

    const body = await (await send(owner)).json();
    expect(body).toMatchObject({ sent: 1, guestIds: [stale.id] });
  });

  it('requires a token and ownership', async () => {
    const owner = await setup();
    const other = await setup();
    expect((await call(`/api/weddings/${owner.eventId}/photo-notifications`, 'POST')).status).toBe(401);
    expect((await send({ ...other, eventId: owner.eventId })).status).toBe(404);
    expect(
      (await call(`/api/weddings/${owner.eventId}/photo-notifications`, 'GET', undefined, other.token)).status,
    ).toBe(404);
  });

  it('counts outcomes in metrics without recipient labels', async () => {
    setEmailSenderForTests(recordingEmailSender());
    const owner = await setup();
    const address = unique('metrics');
    await guestWithEmail(owner, 'Metrika', address);
    await send(owner);
    const text = await registry.metrics();
    expect(text).toMatch(/emails_sent_total\{kind="photos_ready",outcome="sent"\} \d+/);
    expect(text).not.toContain(address);
  });
});
