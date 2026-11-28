import { expect, test } from '@playwright/test';

import { gotoHydrated } from './auth.helpers';
import { createOrganizer, signInUi } from './photos.helpers';

/**
 * M7 (SPEC "cut features"): custom invitation (UC-33), big-album print request
 * (UC-50, second half of UC-51) and the custom design page (UC-52, UC-53) exist
 * only in the frozen demo — no product route, UI or endpoint.
 */
test('cut features have no route, UI or endpoint in the product', async ({ page, request }, testInfo) => {
  const organizer = await createOrganizer('cut', testInfo.project.name);
  for (const path of ['/api/design-requests', `/api/weddings/${organizer.eventId}/design-requests`]) {
    const response = await request.get(path, { headers: { authorization: `Bearer ${organizer.token}` } });
    expect(response.status(), path).toBe(404);
  }

  await signInUi(page, organizer.email);
  const missing = await page.goto('/app/custom-dizajn');
  expect(missing?.status()).toBe(404);

  await gotoHydrated(page, '/app');
  await expect(page.getByRole('link', { name: 'Custom dizajn' })).toHaveCount(0);
  await gotoHydrated(page, '/app/pozivnica');
  await expect(page.getByText('Samo vaša')).toHaveCount(0);
  await gotoHydrated(page, '/app/veliki-album');
  await expect(page.getByText('Uradite ovo za nas')).toHaveCount(0);
});
