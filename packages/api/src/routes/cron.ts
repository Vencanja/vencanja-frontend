import { timingSafeEqual } from 'node:crypto';

import { Hono, type Context } from 'hono';

import { env } from '../env.ts';
import { errorBody, type AppEnv } from '../http.ts';
import { getLogger } from '../logger.ts';
import { readBearerToken } from '../services/auth.ts';
import { runDailyCron } from '../services/cron.ts';

const sameSecret = (given: string, expected: string): boolean => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * `/api/cron/daily` (SPEC §6.5): Vercel Cron sends `GET` with
 * `Authorization: Bearer $CRON_SECRET`; manual runs may use `POST`. Without a
 * configured secret the route is closed. `?now=` injects the time for local and test
 * runs only; production always uses the real clock.
 */
const handler = async (c: Context<AppEnv>) => {
  const secret = env.cronSecret();
  const token = readBearerToken(c.req.header('authorization'));
  if (!secret || !token || !sameSecret(token, secret)) return c.json(errorBody(c, 'unauthorized'), 401);

  const injected = c.req.query('now');
  let now = new Date();
  if (injected && !env.isProduction()) {
    const parsed = new Date(injected);
    if (Number.isNaN(parsed.getTime())) return c.json(errorBody(c, 'badRequest'), 422);
    now = parsed;
  }
  const log = getLogger().child({ requestId: c.get('requestId'), traceId: c.get('traceId') });
  return c.json(await runDailyCron(now, log));
};

export const cronRoutes = new Hono<AppEnv>().get('/cron/daily', handler).post('/cron/daily', handler);
