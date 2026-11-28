import { expect, test } from '@playwright/test';

import { gotoHydrated, linkFromEmail, waitForEmail } from './auth.helpers';
import { addGuest, createOrganizer, filePayload, signInUi } from './photos.helpers';

/** Guest-facing copy per language, from the product's own locale files. */
const COPY = {
  sr: {
    open: 'Otvori pozivnicu',
    notify: 'Javite mi kad bude otvorena',
    willNotify: 'Obavestićemo vas na',
    subject: 'Slike sa venčanja Ana i Marko su spremne',
    view: 'Pogledaj galeriju',
  },
  en: {
    open: 'Open the invitation',
    notify: 'Let me know when it opens',
    willNotify: "We'll let you know at",
    subject: 'Photos from Ana & Marko’s wedding are ready',
    view: 'View gallery',
  },
  ru: {
    open: 'Открыть приглашение',
    notify: 'Сообщите мне, когда откроется',
    willNotify: 'Мы сообщим вам на',
    subject: 'Фото со свадьбы Ana и Marko готовы',
    view: 'Смотреть галерею',
  },
} as const;

/**
 * S11 (UC-41, UC-43, UC-68, SYS-4, SYS-13), in sr, en and ru: a guest leaves an
 * email in their language while the gallery is closed; the organizer opens the
 * gallery manually, approves a photo and notifies guests; the email arrives in
 * Mailpit in the guest's language and its personal link opens the gallery with the
 * photo; sending again emails nobody.
 */
for (const language of ['sr', 'en', 'ru'] as const) {
  test(`S11 photos-ready email in ${language} opens the gallery and is not sent twice`, async ({
    page,
    browser,
  }, testInfo) => {
    const copy = COPY[language];
    const organizer = await createOrganizer(`s11${language}`, testInfo.project.name);
    const guestToken = await addGuest(organizer, 'Jelena Nikolić');
    const guestEmail = `s11-${language}-${testInfo.project.name.replaceAll(/[^a-z]/gi, '')}-${Date.now()}@uspomena.test`;

    // The guest, in their language, asks to be notified (gallery still closed) and sends a photo.
    const guestContext = await browser.newContext();
    await guestContext.addCookies([{ name: 'lang', value: language, domain: 'localhost', path: '/' }]);
    const guest = await guestContext.newPage();
    await gotoHydrated(guest, `/i/${guestToken}`);
    await guest.getByRole('button', { name: copy.open }).click();
    await guest
      .locator('form')
      .filter({ hasText: copy.notify })
      .getByLabel(/^Email/)
      .fill(guestEmail);
    await guest.getByRole('button', { name: copy.notify }).click();
    await expect(guest.getByText(`${copy.willNotify} ${guestEmail}`).first()).toBeVisible();
    await gotoHydrated(guest, `/i/${guestToken}/upload`);
    await guest.getByTestId('file-input').setInputFiles([await filePayload('s11.jpg', 61)]);
    await guest.getByTestId('send-upload').click();
    await expect(guest.locator('.reveal h1')).toBeVisible({ timeout: 45_000 });

    // The organizer (in Serbian) opens the gallery manually and approves the photo.
    await signInUi(page, organizer.email);
    await gotoHydrated(page, '/app/podesavanja');
    await page.getByLabel(/^Ručno/).check();
    await page.getByLabel('Galerija je otvorena za goste').check();
    await page.getByRole('button', { name: 'Sačuvaj', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Podešavanja su sačuvana' })).toBeVisible();
    await gotoHydrated(page, '/app/fotografije');
    await page.locator('.photo-card').first().getByRole('button', { name: 'Odobri' }).click();
    await expect(page.getByText('Sve je pregledano')).toBeVisible();

    // UC-16/UC-43: notify from the dashboard.
    await gotoHydrated(page, '/app');
    const card = page.getByTestId('photo-notifications');
    await expect(card.getByText('Galerija otvorena')).toBeVisible();
    await card.getByRole('button', { name: /Obavesti goste da su slike spremne/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByTestId('email-preview')).toContainText(guestEmail);
    await expect(dialog.getByTestId('email-preview')).toContainText(copy.subject);
    await dialog.getByRole('button', { name: 'Pošalji (1)' }).click();
    await expect(card.getByRole('status')).toHaveText('Obaveštenje je poslato na 1 adresu');

    // SYS-13: the email is in the guest's language and links to their personal gallery.
    const message = await waitForEmail(guestEmail, copy.subject);
    expect(message.HTML).toContain(copy.view);
    const link = linkFromEmail(message);
    expect(link).toContain(`/i/${guestToken}/galerija`);
    await gotoHydrated(guest, new URL(link).pathname);
    await expect(guest.locator('.photo-thumb')).toHaveCount(1);

    // SYS-4: a second send has nobody to email.
    await page.reload();
    await card.getByRole('button', { name: /Obavesti goste da su slike spremne/ }).click();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Nema kome da se pošalje' })).toBeDisabled();
    await guestContext.close();
  });
}
