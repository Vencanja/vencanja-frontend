import { expect, test } from '@playwright/test';

import { gotoHydrated, waitForEmail } from './auth.helpers';
import {
  addGuest,
  createOrganizer,
  currentWedding,
  dateShifted,
  filePayload,
  runCron,
  setEventDate,
  signInUi,
  storageObjects,
} from './photos.helpers';

async function uploadOnePhoto(browser: import('@playwright/test').Browser, guestToken: string) {
  const context = await browser.newContext();
  const guest = await context.newPage();
  await gotoHydrated(guest, `/i/${guestToken}/upload`);
  await guest.getByTestId('file-input').setInputFiles([await filePayload('privacy.jpg', 71)]);
  await guest.getByTestId('send-upload').click();
  await expect(guest.getByRole('heading', { name: 'Hvala vam!' })).toBeVisible({ timeout: 45_000 });
  await context.close();
}

/** S13 (UC-84): the organizer deletes the account; the guest link is gone and so are the files. */
test('S13 the organizer deletes the account; the guest link and the files are gone', async ({
  page,
  browser,
}, testInfo) => {
  const organizer = await createOrganizer('s13', testInfo.project.name);
  const guestToken = await addGuest(organizer, 'Jelena Nikolić');
  await uploadOnePhoto(browser, guestToken);
  expect((await storageObjects(`events/${organizer.eventId}/original`)).length).toBe(1);

  await signInUi(page, organizer.email);
  await gotoHydrated(page, '/app/podesavanja');
  const section = page.getByTestId('delete-account');
  await section.getByRole('button', { name: 'Obriši nalog' }).click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'Trajno obriši' });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(new RegExp(organizer.slug)).fill(organizer.slug);
  await confirm.click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });

  const guest = await browser.newPage();
  await guest.goto(`/i/${guestToken}`);
  await expect(guest.getByText('Pozivnica nije pronađena').first()).toBeVisible();
  for (const folder of ['original', 'web', 'thumb']) {
    expect(await storageObjects(`events/${organizer.eventId}/${folder}`)).toEqual([]);
  }
  // The account can no longer sign in.
  await gotoHydrated(page, '/login');
  await page.getByLabel(/^Email/).fill(organizer.email);
  await page.getByLabel(/^Lozinka/).fill('e2e-lozinka-123');
  await page.getByRole('button', { name: 'Prijavi se' }).click();
  await expect(page.locator('.form-error')).toBeVisible();
});

/**
 * S14 (SYS-9, SYS-10, UC-89): the daily cron warns the organizer once 30 days before
 * the deletion, then purges at the deletion date; the QR gallery shows "archived"
 * and the organizer sees "Podaci su obrisani". Only this event's dates are moved,
 * and the cron runs at the real time, so other data is not affected.
 */
test('S14 cron warns, then deletes; the gallery is archived and the organizer is told', async ({
  page,
  browser,
}, testInfo) => {
  const organizer = await createOrganizer('s14', testInfo.project.name);
  const guestToken = await addGuest(organizer, 'Marija');
  await uploadOnePhoto(browser, guestToken);

  // purge_at about 10 days ahead → inside the 30-day warning window.
  await setEventDate(organizer, dateShifted(10, 3));
  await runCron(new Date());
  const warning = await waitForEmail(organizer.email, 'se brišu');
  expect(warning.Text).toContain('/app/fotografije');

  await signInUi(page, organizer.email);
  await gotoHydrated(page, '/app');
  await expect(page.getByTestId('retention-bar')).toContainText('Podaci se brišu');

  // purge_at in the past → the next run deletes the data.
  await setEventDate(organizer, dateShifted(-2, 3));
  const summary = await runCron(new Date());
  expect(summary.purged).toBeGreaterThanOrEqual(1);
  expect((await currentWedding(organizer)).purgedAt).not.toBeNull();
  expect(await storageObjects(`events/${organizer.eventId}/original`)).toEqual([]);

  await gotoHydrated(page, '/app');
  await expect(page.getByTestId('archived-bar')).toContainText('Podaci su obrisani');
  const guest = await browser.newPage();
  await gotoHydrated(guest, `/w/${organizer.slug}/galerija`);
  await expect(guest.getByRole('heading', { name: 'Ovaj događaj je arhiviran' })).toBeVisible();
  await gotoHydrated(guest, `/w/${organizer.slug}/upload`);
  await expect(guest.getByRole('heading', { name: 'Ovaj događaj je arhiviran' })).toBeVisible();
});

/** S15 (lean scope): no page loads analytics or shows a consent bar. */
test('S15 no analytics script, request or consent bar on any page', async ({ page }) => {
  const analytics =
    /vercel-insights|_vercel\/insights|va\.vercel-scripts|vitals\.vercel|google-analytics|googletagmanager|plausible|segment\.(io|com)|mixpanel|hotjar/i;
  const seen: string[] = [];
  page.on('request', (request) => {
    if (analytics.test(request.url())) seen.push(request.url());
  });
  for (const path of [
    '/',
    '/login',
    '/registracija',
    '/i/seedguest001',
    '/w/ana-i-marko/galerija',
    '/privatnost',
    '/uslovi',
  ]) {
    await gotoHydrated(page, path);
    const scripts = await page
      .locator('script[src]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('src') ?? ''));
    expect(
      scripts.filter((src) => analytics.test(src)),
      path,
    ).toEqual([]);
    await expect(page.getByRole('button', { name: /^(Prihvati|Accept|Принять)$/ })).toHaveCount(0);
  }
  expect(seen).toEqual([]);
  const cookies = (await page.context().cookies()).map((cookie) => cookie.name);
  expect(cookies.filter((name) => !/^(lang|sb-.*)$/.test(name))).toEqual([]);
});
