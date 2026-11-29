import { describe, expect, it } from 'vitest';

import { STATIC_SECURITY_HEADERS, buildCsp, createNonce } from '../src/lib/security/headers';

describe('security headers (SPEC §8.1)', () => {
  it('builds a production CSP with the nonce, Supabase and no eval', () => {
    const csp = buildCsp({ nonce: 'abc', dev: false, supabaseUrl: 'https://ref.supabase.co/' });
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic';");
    expect(csp).toContain("img-src 'self' blob: data: https://ref.supabase.co;");
    expect(csp).toContain("connect-src 'self' https://ref.supabase.co;");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain('upgrade-insecure-requests');
    expect(csp).not.toContain('unsafe-eval');
  });

  it('allows eval and HMR sockets only in development and ignores a bad Supabase URL', () => {
    const csp = buildCsp({ nonce: 'n', dev: true, supabaseUrl: 'not a url' });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("connect-src 'self' ws: wss:");
    expect(csp).not.toContain('upgrade-insecure-requests');
  });

  it('creates distinct nonces and the static headers', () => {
    expect(createNonce()).not.toBe(createNonce());
    expect(createNonce()).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(STATIC_SECURITY_HEADERS.map((header) => header.key)).toEqual([
      'Strict-Transport-Security',
      'X-Content-Type-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'X-Frame-Options',
    ]);
  });
});
