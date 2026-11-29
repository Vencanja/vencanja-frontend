import { Hono } from 'hono';

import { errorBody, type AppEnv } from '../http.ts';
import { notificationSummary, sendPhotoNotifications } from '../services/notifications.ts';

/**
 * "Photos are ready" (UC-16, UC-43, SPEC §6.4). `GET` returns the dialog numbers
 * and an email preview; `POST` claims waiting recipients atomically and sends.
 * Both run behind the onboarding guard and check event ownership.
 */
export const notificationRoutes = new Hono<AppEnv>()
  .get('/weddings/:id/photo-notifications', async (c) => {
    const profile = c.get('profile');
    if (!profile) return c.json(errorBody(c, 'unauthorized'), 401);
    return c.json({ summary: await notificationSummary(profile.id, c.req.param('id')) });
  })
  .post('/weddings/:id/photo-notifications', async (c) => {
    const profile = c.get('profile');
    if (!profile) return c.json(errorBody(c, 'unauthorized'), 401);
    return c.json(await sendPhotoNotifications(profile.id, c.req.param('id')));
  });
