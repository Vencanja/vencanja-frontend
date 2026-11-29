import type { Language } from '@uspomena/shared';

/**
 * Remembers the chosen language (UC-10). Kept apart from `lib/auth/actions` so
 * guest pages with a language switcher don't ship the Supabase auth client.
 */
export const setLocaleCookie = (locale: Language): void => {
  if (typeof document === 'undefined') return;
  document.cookie = `lang=${locale}; path=/; max-age=31536000; samesite=lax`;
  document.documentElement.lang = locale;
};
