import nodemailer, { type Transporter } from 'nodemailer';

import { env } from '../env.ts';

/**
 * Email boundary (SPEC §3.3, DOD M5): local development and tests use SMTP to the
 * Mailpit mailbox from the Supabase CLI; Preview/Production use Resend. Tests
 * replace the sender at this boundary. An unknown `EMAIL_DRIVER` fails closed
 * instead of silently dropping mail.
 */
export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Stable kind for logs and the email log table (`auth_signup`, `photos_ready`, …). */
  kind: string;
  /** Provider idempotency key (stable per logical email), where supported. */
  idempotencyKey?: string;
};

/** Per-message outcome of a batch: delivered to the provider, or failed with a reason. */
export type SendResult = { ok: true; providerId: string | null } | { ok: false; error: string; retryable: boolean };

export type EmailSender = {
  send(message: EmailMessage): Promise<{ providerId: string | null }>;
  /** Sends many messages; never throws for a single bad recipient. */
  sendBatch(messages: EmailMessage[], batchKey?: string): Promise<SendResult[]>;
};

/** A provider-level failure (auth, quota, rate limit, outage) that affects the whole call. */
export class EmailProviderError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'EmailProviderError';
  }
}

const allowed = (to: string): boolean => {
  const list = env.emailAllowlist();
  return list.length === 0 || list.includes(to.trim().toLowerCase());
};

const notAllowed = (to: string): SendResult => ({
  ok: false,
  error: `Recipient not in EMAIL_ALLOWLIST (${to.includes('@') ? to.split('@')[1] : 'unknown domain'}).`,
  retryable: false,
});

let transporter: Transporter | null = null;

const smtpSender = (): EmailSender => {
  const sendOne = async (message: EmailMessage) => {
    transporter ??= nodemailer.createTransport(env.smtpUrl());
    const info = await transporter.sendMail({
      from: env.emailFrom(),
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    return { providerId: info.messageId ?? null };
  };
  return {
    send: sendOne,
    async sendBatch(messages) {
      const results: SendResult[] = [];
      for (const message of messages) {
        try {
          results.push({ ok: true, ...(await sendOne(message)) });
        } catch (error) {
          results.push({ ok: false, error: error instanceof Error ? error.message : String(error), retryable: true });
        }
      }
      return results;
    },
  };
};

/** Resend allows at most 100 emails per batch request. */
export const RESEND_BATCH_LIMIT = 100;
const RESEND_TIMEOUT_MS = 15_000;

type ResendError = { name?: string; message?: string; statusCode?: number | null };

const resendPayload = (message: EmailMessage) => ({
  from: env.emailFrom(),
  to: [message.to],
  subject: message.subject,
  html: message.html,
  text: message.text,
  tags: [{ name: 'kind', value: message.kind.replace(/[^A-Za-z0-9_-]/g, '_') }],
});

/**
 * Resend REST API with `fetch` (no SDK dependency): `POST /emails` and
 * `POST /emails/batch` (≤100, `x-batch-validation: permissive` so one invalid
 * address does not fail the batch), `Idempotency-Key` for retries. The key is sent
 * only in the Authorization header and is never logged.
 */
const resendSender = (): EmailSender => {
  const post = async (path: string, body: unknown, headers: Record<string, string> = {}): Promise<unknown> => {
    let response: Response;
    try {
      response = await fetch(`${env.resendApiUrl()}${path}`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${env.resendApiKey()}`,
          'content-type': 'application/json',
          ...headers,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
      });
    } catch (error) {
      throw new EmailProviderError(
        `Resend is unreachable: ${error instanceof Error ? error.name : 'error'}`,
        null,
        true,
      );
    }
    const json = (await response.json().catch(() => ({}))) as ResendError & Record<string, unknown>;
    if (!response.ok) {
      const retryable =
        response.status === 429 || response.status >= 500 || json.name === 'concurrent_idempotent_requests';
      throw new EmailProviderError(
        `Resend ${response.status} ${json.name ?? ''}: ${json.message ?? ''}`.trim(),
        response.status,
        retryable,
      );
    }
    return json;
  };

  return {
    async send(message) {
      if (!allowed(message.to)) throw new EmailProviderError(notAllowedText(message.to), null, false);
      const body = (await post(
        '/emails',
        resendPayload(message),
        message.idempotencyKey ? { 'Idempotency-Key': message.idempotencyKey } : {},
      )) as { id?: string };
      return { providerId: body.id ?? null };
    },

    async sendBatch(messages, batchKey) {
      const results: SendResult[] = new Array(messages.length);
      const indexes: number[] = [];
      messages.forEach((message, index) => {
        if (allowed(message.to)) indexes.push(index);
        else results[index] = notAllowed(message.to);
      });
      for (let start = 0; start < indexes.length; start += RESEND_BATCH_LIMIT) {
        const chunk = indexes.slice(start, start + RESEND_BATCH_LIMIT);
        const headers: Record<string, string> = { 'x-batch-validation': 'permissive' };
        if (batchKey) headers['Idempotency-Key'] = `${batchKey}:${start / RESEND_BATCH_LIMIT}`;
        try {
          const body = (await post(
            '/emails/batch',
            chunk.map((index) => resendPayload(messages[index] as EmailMessage)),
            headers,
          )) as { data?: { id: string }[]; errors?: { index: number; message: string }[] };
          const failed = new Map((body.errors ?? []).map((entry) => [entry.index, entry.message]));
          // Permissive mode returns ids for the accepted emails in request order.
          const ids = [...(body.data ?? [])];
          chunk.forEach((index, position) => {
            const error = failed.get(position);
            results[index] =
              error !== undefined
                ? { ok: false, error, retryable: false }
                : { ok: true, providerId: ids.shift()?.id ?? null };
          });
        } catch (error) {
          const retryable = error instanceof EmailProviderError ? error.retryable : true;
          const text = error instanceof Error ? error.message : String(error);
          chunk.forEach((index) => {
            results[index] = { ok: false, error: text, retryable };
          });
        }
      }
      return results;
    },
  };
};

const notAllowedText = (to: string): string => (notAllowed(to) as { error: string }).error;

let testSender: EmailSender | null = null;

export const getEmailSender = (): EmailSender => {
  const driver = env.emailDriver();
  if (driver === 'smtp') return smtpSender();
  return resendSender();
};

/** Test double at the documented boundary; tests never open an SMTP or HTTP connection. */
export const setEmailSenderForTests = (sender: EmailSender | null): void => {
  testSender = sender;
};

export const emailSender = (): EmailSender => testSender ?? getEmailSender();

/** A recording test double (DOD M5): collects messages and can fail chosen recipients. */
export const recordingEmailSender = (
  options: { failFor?: (message: EmailMessage) => string | null } = {},
): EmailSender & { sent: EmailMessage[] } => {
  const sent: EmailMessage[] = [];
  return {
    sent,
    async send(message) {
      const failure = options.failFor?.(message);
      if (failure) throw new EmailProviderError(failure, null, false);
      sent.push(message);
      return { providerId: `test-${sent.length}` };
    },
    async sendBatch(messages) {
      return messages.map((message) => {
        const failure = options.failFor?.(message);
        if (failure) return { ok: false as const, error: failure, retryable: false };
        sent.push(message);
        return { ok: true as const, providerId: `test-${sent.length}` };
      });
    },
  };
};
