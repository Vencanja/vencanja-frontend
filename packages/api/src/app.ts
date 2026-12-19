import { Hono, type Context } from 'hono';

import { env } from './env.ts';
import { errorHandler, notFoundHandler } from './errors.ts';
import type { AppEnv } from './http.ts';
import { language } from './middleware/language.ts';
import { metricsMiddleware } from './middleware/metrics.ts';
import { adminGuard } from './middleware/admin.ts';
import { onboardingGuard } from './middleware/onboarding.ts';
import { clientIp, rateLimitByIp } from './middleware/rate-limit.ts';
import { requestContext } from './middleware/request-context.ts';
import { requestLogger } from './middleware/request-logger.ts';
import { adminRoutes } from './routes/admin.ts';
import { authEmailRoutes } from './routes/auth-email.ts';
import { authRoutes } from './routes/auth.ts';
import { cronRoutes } from './routes/cron.ts';
import { diagnosticsRoutes } from './routes/diagnostics.ts';
import { designRequestRoutes } from './routes/design-requests.ts';
import { guestRoutes } from './routes/guests.ts';
import { healthRoutes } from './routes/health.ts';
import { metricsRoutes } from './routes/metrics.ts';
import { notificationRoutes } from './routes/notifications.ts';
import { onboardingRoutes } from './routes/onboarding.ts';
import { photoRoutes } from './routes/photos.ts';
import { publicRoutes } from './routes/public.ts';
import { uploadRoutes } from './routes/uploads.ts';
import { weddingRoutes } from './routes/weddings.ts';

const app = new Hono<AppEnv>().basePath('/api');

app.use('*', requestContext());
app.use('*', language());
app.use('*', metricsMiddleware());
app.use('*', requestLogger());

app.route('/', healthRoutes);
app.route('/', metricsRoutes);
app.route('/', authEmailRoutes);
app.route('/', diagnosticsRoutes);
app.route('/', authRoutes);
app.route('/', cronRoutes);
app.route('/', onboardingRoutes);

// Organizer data routes: 401 without a token, 409 onboardingRequired until UC-81 is done.
for (const prefix of ['/weddings/*', '/guests/*', '/photos/*']) app.use(prefix, onboardingGuard());
app.route('/', weddingRoutes);
app.route('/', guestRoutes);
app.route('/', photoRoutes);
app.route('/', notificationRoutes);
app.route('/', designRequestRoutes);

// SYS-12: the public guest API is limited by trusted IP; RSVP/notify have the stricter
// write window on top of the general read limit. Middleware is registered before the
// routes so it wraps them.
app.use(
  '/public/*',
  rateLimitByIp(() => ({
    scope: 'public-read',
    limit: env.rateLimitPublicReadPerMin(),
    windowMs: 60_000,
  })),
);
for (const path of [
  '/public/invitations/:token/rsvp',
  '/public/invitations/:token/notify',
  '/public/weddings/:slug/notify',
]) {
  app.use(
    path,
    rateLimitByIp(() => ({
      scope: 'public-write',
      limit: env.rateLimitPublicWritePer10Min(),
      windowMs: 600_000,
    })),
  );
}

app.route('/', publicRoutes);

// Upload issuance is limited per invitation token or wedding slug + trusted IP (SYS-12).
const uploadIdentity = (c: Context<AppEnv>) => `${c.req.param('token') ?? c.req.param('slug') ?? ''}|${clientIp(c)}`;
for (const path of ['/public/invitations/:token/uploads', '/public/weddings/:slug/uploads']) {
  app.use(
    path,
    rateLimitByIp(
      () => ({ scope: 'public-upload', limit: env.rateLimitUploadsPer10Min(), windowMs: 600_000 }),
      uploadIdentity,
    ),
  );
}
app.route('/', uploadRoutes);

// Superadmin routes: 401 without a token, 403 for every other role.
app.use('/admin/*', adminGuard());
app.route('/', adminRoutes);

app.notFound(notFoundHandler);
app.onError(errorHandler);

export { app };
