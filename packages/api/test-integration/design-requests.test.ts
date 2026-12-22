import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';

import { app } from '../src/app.ts';
import { closeDb, getDb } from '../src/db/client.ts';
import { profiles } from '../src/db/schema.ts';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const adminHeaders = {
  apikey: serviceKey,
  authorization: `Bearer ${serviceKey}`,
  'content-type': 'application/json',
};
const password = 'integration-123';
const created: string[] = [];
const unique = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}@uspomena.test`;

const createAuthUser = async (email: string): Promise<string> => {
  const response = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { locale: 'sr' } }),
  });
  const body = (await response.json()) as { id: string };
  created.push(body.id);
  return body.id;
};

const signIn = async (email: string): Promise<string> => {
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: publishableKey || serviceKey, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = (await response.json()) as { access_token?: string };
  return body.access_token ?? '';
};

const call = (path: string, method: string, token: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

const organizer = async (phone = '064 123 4567') => {
  const email = unique('custom-organizer');
  await createAuthUser(email);
  const token = await signIn(email);
  const onboarding = await call('/api/onboarding', 'POST', token, {
    type: 'wedding',
    partner1: 'Ana',
    partner2: 'Marko',
    date: '2027-06-12',
    phone,
  });
  const body = (await onboarding.json()) as { wedding: { id: string } };
  return { token, eventId: body.wedding.id, email };
};

afterAll(async () => {
  const db = getDb();
  for (const id of created) {
    await db.delete(profiles).where(eq(profiles.id, id));
    await fetch(`${supabaseUrl}/auth/v1/admin/users/${id}`, {
      method: 'DELETE',
      headers: adminHeaders,
    });
  }
  await closeDb();
});

describe('custom invitation design requests', () => {
  it('creates a request with the account phone and lists it for the owner', async () => {
    const { token, eventId } = await organizer();
    const createdResponse = await call(`/api/weddings/${eventId}/design-requests`, 'POST', token, {
      colors: 'sage green and cream',
      deadline: '2027-04-01',
      description: 'Illustration of our church.',
    });
    expect(createdResponse.status).toBe(201);
    const createdBody = (await createdResponse.json()) as {
      request: { id: string; contactPhone: string; status: string };
    };
    expect(createdBody.request.contactPhone).toBe('+381641234567');
    expect(createdBody.request.status).toBe('received');

    const listResponse = await call(`/api/weddings/${eventId}/design-requests`, 'GET', token);
    expect(listResponse.status).toBe(200);
    const listBody = (await listResponse.json()) as { requests: Array<{ id: string }> };
    expect(listBody.requests.map((request) => request.id)).toContain(createdBody.request.id);
  });

  it('requires a deadline and rejects an account without a phone', async () => {
    const withPhone = await organizer();
    await getDb().update(profiles).set({ phone: '' }).where(eq(profiles.email, withPhone.email));
    const { token, eventId } = withPhone;
    const noPhone = await call(`/api/weddings/${eventId}/design-requests`, 'POST', token, {
      deadline: '2027-04-01',
      description: 'A modern invitation',
    });
    expect(noPhone.status).toBe(422);
    expect((await noPhone.json()).code).toBe('phoneRequiredForCustomDesign');

    const validPhone = await organizer('064 999 0000');
    const emptyDescription = await call(
      `/api/weddings/${validPhone.eventId}/design-requests`,
      'POST',
      validPhone.token,
      { deadline: '2027-04-01', colors: '', description: '   ' },
    );
    expect(emptyDescription.status).toBe(201);

    const missingDeadline = await call(
      `/api/weddings/${validPhone.eventId}/design-requests`,
      'POST',
      validPhone.token,
      { description: 'Invitation without deadline' },
    );
    expect(missingDeadline.status).toBe(422);
    expect((await missingDeadline.json()).code).toBe('customDeadlineRequired');
  });

  it('allows a superadmin to update status and designer note', async () => {
    const organizerResult = await organizer();
    const createResponse = await call(
      `/api/weddings/${organizerResult.eventId}/design-requests`,
      'POST',
      organizerResult.token,
      { deadline: '2027-04-15', description: 'Natural boho invitation.' },
    );
    const createBody = (await createResponse.json()) as { request: { id: string } };

    const adminEmail = unique('custom-admin');
    const adminId = await createAuthUser(adminEmail);
    await getDb().insert(profiles).values({
      id: adminId,
      role: 'superadmin',
      email: adminEmail,
      name: 'Admin',
      onboardedAt: new Date(),
    });
    const adminToken = await signIn(adminEmail);

    const update = await call(`/api/admin/design-requests/${createBody.request.id}`, 'PATCH', adminToken, {
      status: 'in_progress',
      designerNote: 'We will prepare the first proposal.',
    });
    expect(update.status).toBe(200);
    const updated = (await update.json()) as {
      request: { status: string; designerNote: string };
    };
    expect(updated.request.status).toBe('in_progress');
    expect(updated.request.designerNote).toBe('We will prepare the first proposal.');

    const list = await call('/api/admin/design-requests', 'GET', adminToken);
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as { requests: Array<{ id: string; organizer: { phone: string } }> };
    expect(listBody.requests.find((request) => request.id === createBody.request.id)?.organizer.phone).toBe('+381641234567');
  });
});
