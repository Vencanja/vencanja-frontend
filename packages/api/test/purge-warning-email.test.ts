import { describe, expect, it } from 'vitest';

import { renderPurgeWarning } from '../src/emails/purge-warning.ts';

/** SYS-10 warning email (lean scope): one email, sr/en/ru, with the download link. */
describe('purge warning email', () => {
  it.each([
    ['sr', 'Fotografije sa vašeg događaja se brišu 1. oktobar 2027.', 'Preuzmi fotografije', '3 mes.'],
    ['en', 'Photos from your event will be deleted on 1 October 2027', 'Download photos', '3 months'],
    ['ru', 'Фото с вашего события будут удалены 1 октября 2027 г.', 'Скачать фото', '3 мес.'],
  ] as const)('renders the %s warning with the date and the Photos link', async (locale, subject, button, months) => {
    const date = { sr: '1. oktobar 2027.', en: '1 October 2027', ru: '1 октября 2027 г.' }[locale];
    const email = await renderPurgeWarning({
      locale,
      names: 'Ana & Marko',
      retentionMonths: 3,
      date,
      link: 'https://uspomena.test/app/fotografije',
    });
    expect(email.subject).toBe(subject);
    expect(email.html).toContain(button);
    expect(email.html).toContain('href="https://uspomena.test/app/fotografije"');
    expect(email.text).toContain(months);
    expect(email.text).toContain('Ana &amp; Marko'.replace('&amp;', '&'));
  });
});
