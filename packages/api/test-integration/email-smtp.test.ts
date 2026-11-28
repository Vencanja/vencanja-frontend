import { describe, expect, it } from 'vitest';

import { getEmailSender } from '../src/services/email.ts';

/**
 * Local SMTP sender (DOD M5) against the real Mailpit from the Supabase CLI: a batch
 * is delivered one message per recipient and nothing leaves the machine.
 */
const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';

type MailpitList = { messages?: { ID: string; Subject: string; To: { Address: string }[] }[] };

const inbox = async (address: string): Promise<MailpitList['messages']> => {
  const list = (await (
    await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`)
  ).json()) as MailpitList;
  return list.messages ?? [];
};

describe('SMTP EmailSender (local Mailpit)', () => {
  it('delivers each message of a batch to its recipient', async () => {
    process.env.EMAIL_DRIVER = 'smtp';
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const recipients = [`smtp-a-${stamp}@uspomena.test`, `smtp-b-${stamp}@uspomena.test`];
    const results = await getEmailSender().sendBatch(
      recipients.map((to) => ({
        to,
        subject: `Test batch ${stamp}`,
        text: 'Pogledajte galeriju',
        html: '<p>Pogledajte galeriju</p>',
        kind: 'photos_ready',
      })),
    );
    expect(results.every((result) => result.ok)).toBe(true);

    for (const address of recipients) {
      let messages: MailpitList['messages'] = [];
      for (let attempt = 0; attempt < 20 && !messages?.length; attempt++) {
        messages = await inbox(address);
        if (!messages?.length) await new Promise((resolve) => setTimeout(resolve, 250));
      }
      expect(messages?.map((entry) => entry.Subject)).toEqual([`Test batch ${stamp}`]);
    }
  });
});
