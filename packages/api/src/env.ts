/**
 * Server configuration (docs/mvp/ENVIRONMENT.md §2). Values are read lazily so
 * that bundling the API during `next build` never needs runtime secrets; a
 * missing or invalid required variable fails at the first request with a clear
 * server-side error instead of silently selecting an insecure default.
 */
const read = (name: string): string | undefined => process.env[name]?.trim() || undefined;

const required = (name: string): string => {
  const value = read(name);
  if (!value) {
    throw new Error(`${name} is not set. See docs/mvp/ENVIRONMENT.md and apps/web/.env.example.`);
  }
  return value;
};

const integer = (name: string, fallback: number): number => {
  const raw = read(name);
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer, received "${raw}".`);
  }
  return value;
};

export const env = {
  databaseUrl: () => required('DATABASE_URL'),
  supabaseUrl: () => (read('NEXT_PUBLIC_SUPABASE_URL') ?? read('SUPABASE_URL') ?? '').replace(/\/$/, ''),
  /** Server-only key; never expose it to the browser or log it. */
  supabaseServiceKey: () => required('SUPABASE_SERVICE_ROLE_KEY'),
  appUrl: () => read('APP_URL') ?? 'http://localhost:3000',
  version: () => read('APP_VERSION') ?? '0.1.0',
  nodeEnv: () => read('NODE_ENV') ?? 'development',
  isProduction: () => (read('NODE_ENV') ?? 'development') === 'production',
  retentionMonthsDefault: () => integer('RETENTION_MONTHS_DEFAULT', 3),
  eventStorageLimitMbDefault: () => integer('EVENT_STORAGE_LIMIT_MB_DEFAULT', 50),
  maxUploadMb: () => integer('MAX_UPLOAD_MB', 30),
  emailDriver: () => {
    const driver = read('EMAIL_DRIVER') ?? 'smtp';
    if (driver !== 'smtp' && driver !== 'resend') {
      throw new Error(`EMAIL_DRIVER must be "smtp" or "resend", received "${driver}".`);
    }
    return driver;
  },
  smtpUrl: () => read('SMTP_URL') ?? 'smtp://127.0.0.1:54325',
  /** Server-only Resend key (Preview/Production); never logged. */
  resendApiKey: () => required('RESEND_API_KEY'),
  resendApiUrl: () => read('RESEND_API_URL') ?? 'https://api.resend.com',
  /** Preview only: comma-separated recipients that may receive real email; empty = everyone. */
  emailAllowlist: (): string[] =>
    (read('EMAIL_ALLOWLIST') ?? '')
      .split(',')
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  emailFrom: () => read('EMAIL_FROM') ?? 'Uspomena <noreply@uspomena.local>',
  authHookSecret: () => read('SUPABASE_AUTH_HOOK_SECRET') ?? '',
  metricsEnabled: () => read('METRICS_ENABLED') === 'true',
  /** Local-only tester support bundle; hard-disabled outside local development. */
  diagnosticsEnabled: () => read('DIAGNOSTICS_ENABLED') === 'true',
  metricsToken: () => read('METRICS_TOKEN') ?? '',
  /** Bearer secret for the daily cron (Vercel Cron and manual runs); empty disables the route. */
  cronSecret: () => read('CRON_SECRET') ?? '',
  /** Fixed-window limits (SYS-12, SPEC §8.2); values live in env. */
  rateLimitPublicReadPerMin: () => integer('RATE_LIMIT_PUBLIC_READ_PER_MIN', 300),
  rateLimitPublicWritePer10Min: () => integer('RATE_LIMIT_PUBLIC_WRITE_PER_10_MIN', 30),
  rateLimitAuthenticatedPer10Min: () => integer('RATE_LIMIT_AUTHENTICATED_PER_10_MIN', 30),
  rateLimitUploadsPer10Min: () => integer('RATE_LIMIT_UPLOADS_PER_10_MIN', 20),
  /** HMAC key for rate-limit buckets, so no raw IP or token is stored (§8.1). */
  rateLimitSecret: () => read('RATE_LIMIT_SECRET') ?? required('SUPABASE_SERVICE_ROLE_KEY'),
};
