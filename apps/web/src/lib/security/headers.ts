/**
 * Security headers (SPEC §8.1). The static ones are set for every response in
 * `next.config.ts`; the Content-Security-Policy carries a per-request nonce and
 * is set by `proxy.ts` for pages.
 */
export const STATIC_SECURITY_HEADERS = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // The upload page may open the camera; nothing else is used.
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'X-Frame-Options', value: 'DENY' },
] as const;

/** A fresh, unguessable nonce per request (base64 of 16 random bytes). */
export const createNonce = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
};

const originOf = (url: string): string | null => {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
};

/**
 * Self + Supabase only (Storage signed URLs for images, uploads and the auth
 * client); no analytics origins because the MVP has none (S15). Inline style
 * attributes need `'unsafe-inline'` for styles; scripts stay nonce-only, and
 * `'unsafe-eval'` exists only in development (React debugging, per the Next docs).
 */
export const buildCsp = ({ nonce, dev, supabaseUrl }: { nonce: string; dev: boolean; supabaseUrl: string }) => {
  const supabase = originOf(supabaseUrl);
  const extra = supabase ? ` ${supabase}` : '';
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data:${extra}`,
    "font-src 'self' data:",
    `connect-src 'self'${extra}${dev ? ' ws: wss:' : ''}`,
    `media-src 'self' blob:${extra}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (!dev) directives.push('upgrade-insecure-requests');
  return directives.join('; ');
};
