import { expect, test } from '@playwright/test';

import { gotoHydrated } from './auth.helpers';
import { BASE } from './photos.helpers';

/**
 * SPEC §8.1 security headers. Pages get a per-request nonce CSP, every response
 * (API included) the static headers, and the main pages hydrate and load their
 * images without a CSP violation. Against a Preview, set E2E_BASE_URL.
 */
const PAGES = ['/', '/login', '/registracija', '/i/seedguest001', '/i/seedguest001/upload', '/w/ana-i-marko/galerija'];

test('pages and the API send the security headers; the CSP nonce changes per request', async ({ request }) => {
  const nonces = new Set<string>();
  for (const path of ['/', '/i/seedguest001', '/i/seedguest001']) {
    const response = await request.get(path);
    const headers = response.headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['strict-transport-security']).toContain('max-age=');
    expect(headers['permissions-policy']).toContain('camera=(self)');
    const csp = headers['content-security-policy'] ?? '';
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
    expect(nonce, path).toBeTruthy();
    expect(await response.text()).toContain(`nonce="${nonce}"`);
    nonces.add(nonce ?? '');
  }
  expect(nonces.size).toBe(3);
  if (!BASE.startsWith('http://localhost')) {
    // Production builds never allow eval, and guest pages are never shared-cached (SPEC §3.3).
    expect((await request.get('/')).headers()['content-security-policy']).not.toContain('unsafe-eval');
    expect((await request.get('/i/seedguest001')).headers()['cache-control']).toBe('private, no-store');
  }

  const api = (await request.get('/api/health')).headers();
  expect(api['x-content-type-options']).toBe('nosniff');
  expect(api['strict-transport-security']).toContain('max-age=');
});

test('main pages hydrate without Content-Security-Policy violations', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(message.text())) violations.push(message.text());
  });
  for (const path of PAGES) await gotoHydrated(page, path);
  expect(violations).toEqual([]);
});
