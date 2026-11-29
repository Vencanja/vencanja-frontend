import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';

import { app } from '../src/app.ts';
import { closeDb, getDb } from '../src/db/client.ts';
import { events, guests, photos, profiles } from '../src/db/schema.ts';

/**
 * Account self-deletion (UC-84, lean scope) against the real local database,
 * Storage and Auth: the event address must be typed, the superadmin cannot delete
 * themselves this way, and a confirmed deletion removes every file, row and the
 * login immediately.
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
  const email = unique('selfdelete');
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

const objectExists = async (path: string): Promise<boolean> =>
  (
    await fetch(`${supabaseUrl}/storage/v1/object/photos/${path}`, {
      method: 'HEAD',
      headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}` },
    })
  ).ok;

describe('DELETE /api/auth/me (UC-84)', () => {
  it('requires a token and refuses the superadmin', async () => {
    expect((await call('/api/auth/me', 'DELETE', { confirmSlug: 'x' })).status).toBe(401);
    // A superadmin profile for a fresh Auth user (as in admin.test.ts).
    const email = unique('selfdelete-admin');
    const id = await createUser(email);
    await getDb().insert(profiles).values({ id, role: 'superadmin', email, name: 'Admin', onboardedAt: new Date() });
    const adminToken = await signIn(email);
    const response = await call('/api/auth/me', 'DELETE', { confirmSlug: 'x' }, adminToken);
    expect(response.status).toBe(403);
  });

  it('keeps everything when the typed address does not match', async () => {
    const owner = await setup();
    await uploadOne(owner.guestToken);
    const response = await call('/api/auth/me', 'DELETE', { confirmSlug: 'pogresna-adresa' }, owner.token);
    expect(response.status).toBe(422);
    expect((await response.json()).code).toBe('confirmSlugMismatch');
    const [event] = await getDb().select().from(events).where(eq(events.id, owner.eventId));
    expect(event?.id).toBe(owner.eventId);
  });

  it('deletes files, event, guests, photos, profile and the login at once', async () => {
    const owner = await setup();
    const photo = await uploadOne(owner.guestToken);
    const [event] = await getDb().select().from(events).where(eq(events.id, owner.eventId));
    const ownerId = event?.ownerId ?? '';
    for (const path of photo.paths) expect(await objectExists(path)).toBe(true);

    const response = await call(
      '/api/auth/me',
      'DELETE',
      { confirmSlug: ` ${event?.slug.toUpperCase()} ` },
      owner.token,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true });

    for (const path of photo.paths) expect(await objectExists(path)).toBe(false);
    expect(await getDb().select().from(events).where(eq(events.id, owner.eventId))).toHaveLength(0);
    expect(await getDb().select().from(guests).where(eq(guests.eventId, owner.eventId))).toHaveLength(0);
    expect(await getDb().select().from(photos).where(eq(photos.eventId, owner.eventId))).toHaveLength(0);
    expect(await getDb().select().from(profiles).where(eq(profiles.id, ownerId))).toHaveLength(0);

    // The Auth user is gone: the old session and a new sign-in both fail.
    expect((await call('/api/auth/me', 'GET', undefined, owner.token)).status).toBe(401);
    const authUser = await fetch(`${supabaseUrl}/auth/v1/admin/users/${ownerId}`, { headers: adminHeaders });
    expect(authUser.status).toBe(404);

    // The guest's personal link no longer exists.
    expect((await call(`/api/public/invitations/${owner.guestToken}`, 'GET')).status).toBe(404);
  });
});
