import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

import { isAuthConfigured, supabaseKey, supabaseUrl } from '@/lib/auth/config';
import { buildCsp, createNonce } from '@/lib/security/headers';

/**
 * Guest and public pages must never land in a shared cache (SPEC §3.3), and a
 * nonce-based CSP will also require dynamic rendering.
 */
const GUEST_PATH = /^\/(i|w)(\/|$)/;
/** Signed-out visitors are sent to the login page; this is UX, not authorization. */
const PROTECTED_PATH = /^\/(app|admin|onboarding)(\/|$)/;

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // SPEC §8.1: a per-request nonce; Next reads it from the request CSP header and
  // puts it on its own inline scripts (pages are rendered dynamically).
  const csp = buildCsp({ nonce: createNonce(), dev: process.env.NODE_ENV === 'development', supabaseUrl });
  request.headers.set('Content-Security-Policy', csp);
  let response = NextResponse.next({ request });

  if (isAuthConfigured() && (GUEST_PATH.test(pathname) || PROTECTED_PATH.test(pathname))) {
    const supabase = createServerClient(supabaseUrl, supabaseKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user && PROTECTED_PATH.test(pathname)) {
      const login = request.nextUrl.clone();
      login.pathname = '/login';
      login.search = `?next=${encodeURIComponent(pathname)}`;
      return NextResponse.redirect(login);
    }
  }

  if (GUEST_PATH.test(pathname)) response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  // Every page; not the API, static assets or link prefetches (Next CSP guide).
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
