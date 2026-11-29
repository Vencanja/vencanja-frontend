import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  EmailProviderError,
  getEmailSender,
  RESEND_BATCH_LIMIT,
  recordingEmailSender,
  type EmailMessage,
} from '../src/services/email.ts';

/**
 * Resend sender (DOD M5) against a local stub of the Resend REST API: no real
 * email leaves the machine. Covers single and batch sends, the 100-per-batch
 * limit, permissive batch errors, idempotency headers, the Preview allowlist and
 * retryable provider failures.
 */
type Captured = { path: string; headers: IncomingHttpHeaders; body: unknown };
let server: Server;
let captured: Captured[] = [];
let reply: (path: string, body: unknown) => { status: number; json: unknown } = () => ({ status: 200, json: {} });

beforeAll(async () => {
  server = createServer((request, response) => {
    let raw = '';
    request.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    request.on('end', () => {
      const body = raw ? (JSON.parse(raw) as unknown) : null;
      captured.push({ path: request.url ?? '', headers: request.headers, body });
      const { status, json } = reply(request.url ?? '', body);
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(json));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const saved = { ...process.env };
beforeEach(() => {
  captured = [];
  process.env.EMAIL_DRIVER = 'resend';
  process.env.RESEND_API_KEY = 're_test_key';
  process.env.RESEND_API_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.EMAIL_FROM = 'Uspomena <noreply@uspomena.test>';
  delete process.env.EMAIL_ALLOWLIST;
});
afterEach(() => {
  process.env = { ...saved };
});

const message = (to: string, extra: Partial<EmailMessage> = {}): EmailMessage => ({
  to,
  subject: 'Slike su spremne',
  text: 'Pogledajte galeriju',
  html: '<p>Pogledajte galeriju</p>',
  kind: 'photos_ready',
  ...extra,
});

describe('Resend EmailSender', () => {
  it('sends one email with the key, sender, tag and idempotency key', async () => {
    reply = () => ({ status: 200, json: { id: 'email-1' } });
    const result = await getEmailSender().send(message('ana@uspomena.test', { idempotencyKey: 'photos_ready:g1' }));
    expect(result).toEqual({ providerId: 'email-1' });
    const [call] = captured;
    expect(call?.path).toBe('/emails');
    expect(call?.headers.authorization).toBe('Bearer re_test_key');
    expect(call?.headers['idempotency-key']).toBe('photos_ready:g1');
    expect(call?.body).toEqual({
      from: 'Uspomena <noreply@uspomena.test>',
      to: ['ana@uspomena.test'],
      subject: 'Slike su spremne',
      html: '<p>Pogledajte galeriju</p>',
      text: 'Pogledajte galeriju',
      tags: [{ name: 'kind', value: 'photos_ready' }],
    });
  });

  it('batches at most 100 per request in permissive mode and maps per-email errors', async () => {
    reply = (_path, body) => {
      const emails = body as { to: string[] }[];
      const errors = emails
        .map((email, index) => (email.to[0]?.startsWith('bad') ? { index, message: 'Invalid `to` field.' } : null))
        .filter(Boolean);
      const data = emails.filter((email) => !email.to[0]?.startsWith('bad')).map((_, index) => ({ id: `id-${index}` }));
      return { status: 200, json: { data, errors } };
    };
    const messages = Array.from({ length: 150 }, (_, index) =>
      message(index === 3 ? 'bad-address' : `guest${index}@uspomena.test`),
    );
    const results = await getEmailSender().sendBatch(messages, 'notify:event-1:run-1');

    expect(captured.map((call) => (call.body as unknown[]).length)).toEqual([RESEND_BATCH_LIMIT, 50]);
    expect(captured.every((call) => call.path === '/emails/batch')).toBe(true);
    expect(captured.map((call) => call.headers['x-batch-validation'])).toEqual(['permissive', 'permissive']);
    expect(captured.map((call) => call.headers['idempotency-key'])).toEqual([
      'notify:event-1:run-1:0',
      'notify:event-1:run-1:1',
    ]);
    expect(results[3]).toEqual({ ok: false, error: 'Invalid `to` field.', retryable: false });
    expect(results[4]).toEqual({ ok: true, providerId: 'id-3' });
    expect(results.filter((result) => result.ok)).toHaveLength(149);
  });

  it('marks a whole chunk retryable on 429/5xx and not retryable on an invalid key', async () => {
    reply = () => ({ status: 429, json: { name: 'rate_limit_exceeded', message: 'Too many requests' } });
    const limited = await getEmailSender().sendBatch([message('a@uspomena.test'), message('b@uspomena.test')]);
    expect(limited.every((result) => !result.ok && result.retryable)).toBe(true);

    reply = () => ({ status: 401, json: { name: 'invalid_api_key', message: 'API key is invalid' } });
    const unauthorized = await getEmailSender().sendBatch([message('a@uspomena.test')]);
    expect(unauthorized[0]).toMatchObject({ ok: false, retryable: false });
    await expect(getEmailSender().send(message('a@uspomena.test'))).rejects.toBeInstanceOf(EmailProviderError);
  });

  it('honours the Preview allowlist without calling Resend for other recipients', async () => {
    process.env.EMAIL_ALLOWLIST = 'Tester@Uspomena.test, owner@uspomena.test';
    reply = () => ({ status: 200, json: { data: [{ id: 'only-one' }], errors: [] } });
    const results = await getEmailSender().sendBatch([message('tester@uspomena.test'), message('stranger@gmail.com')]);
    expect(results[0]).toEqual({ ok: true, providerId: 'only-one' });
    expect(results[1]).toMatchObject({ ok: false, retryable: false });
    expect(String((results[1] as { error: string }).error)).toContain('gmail.com');
    expect(captured).toHaveLength(1);
    expect((captured[0]?.body as { to: string[] }[]).map((email) => email.to[0])).toEqual(['tester@uspomena.test']);
    await expect(getEmailSender().send(message('stranger@gmail.com'))).rejects.toThrow(/EMAIL_ALLOWLIST/);
  });

  it('reports an unreachable provider as retryable', async () => {
    process.env.RESEND_API_URL = 'http://127.0.0.1:9';
    const [result] = await getEmailSender().sendBatch([message('a@uspomena.test')]);
    expect(result).toMatchObject({ ok: false, retryable: true });
  });
});

describe('recording test double', () => {
  it('records sent messages and fails chosen recipients', async () => {
    const sender = recordingEmailSender({ failFor: (m) => (m.to.startsWith('fail') ? 'boom' : null) });
    const results = await sender.sendBatch([message('ok@uspomena.test'), message('fail@uspomena.test')]);
    expect(results).toEqual([
      { ok: true, providerId: 'test-1' },
      { ok: false, error: 'boom', retryable: false },
    ]);
    expect(sender.sent.map((m) => m.to)).toEqual(['ok@uspomena.test']);
    await expect(sender.send(message('fail@uspomena.test'))).rejects.toThrow('boom');
  });
});
