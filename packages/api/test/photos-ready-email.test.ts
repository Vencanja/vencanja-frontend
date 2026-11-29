import { describe, expect, it } from 'vitest';

import { renderPhotosReady } from '../src/emails/photos-ready.ts';

/** "Photos are ready" templates (DOD M5): sr/en/ru, wedding and celebration, personal link. */
const base = {
  partner1: 'Ana',
  partner2: 'Marko',
  name: 'Jelena',
  link: 'https://uspomena.test/i/abcDEF123456/galerija',
};

describe('photos-ready email', () => {
  it.each([
    [
      'sr',
      'Slike sa venčanja Ana i Marko su spremne',
      'Dragi Jelena, slike sa našeg venčanja su spremne!',
      'Pogledaj galeriju',
    ],
    [
      'en',
      'Photos from Ana & Marko’s wedding are ready',
      'Dear Jelena, the photos from our wedding are ready!',
      'View gallery',
    ],
    ['ru', 'Фото со свадьбы Ana и Marko готовы', 'Дорогие Jelena, фото с нашей свадьбы готовы!', 'Смотреть галерею'],
  ] as const)('renders the wedding email in %s with the personal link', async (locale, subject, intro, button) => {
    const email = await renderPhotosReady({ ...base, locale, eventType: 'wedding' });
    expect(email.subject).toBe(subject);
    expect(email.html).toContain(`lang="${locale}"`);
    expect(email.html).toContain(intro);
    expect(email.html).toContain(button);
    expect(email.html).toContain(`href="${base.link}"`);
    expect(email.text).toContain(intro);
    expect(email.text).toContain(base.link);
  });

  it.each([
    ['sr', 'Luka: slike sa proslave su spremne', 'slike sa proslave su spremne'],
    ['en', 'Photos from Luka’s celebration are ready', 'the photos from the celebration are ready'],
    ['ru', 'Фото с праздника Luka готовы', 'фото с праздника готовы'],
  ] as const)('uses the celebration wording and signature in %s', async (locale, subject, intro) => {
    const email = await renderPhotosReady({
      ...base,
      partner1: 'Luka',
      partner2: '',
      locale,
      eventType: 'celebration',
    });
    expect(email.subject).toBe(subject);
    expect(email.text).toContain(intro);
    expect(email.text).not.toContain('Marko');
  });

  it('greets a QR subscriber without a name neutrally and escapes HTML', async () => {
    const email = await renderPhotosReady({ ...base, name: '  ', locale: 'sr', eventType: 'wedding' });
    expect(email.text).toContain('Dragi goste,');
    const hostile = await renderPhotosReady({
      ...base,
      name: '<script>x</script>',
      locale: 'en',
      eventType: 'wedding',
    });
    expect(hostile.html).not.toContain('<script>x</script>');
    expect(hostile.html).toContain('&lt;script&gt;');
  });
});
