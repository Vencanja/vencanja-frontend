import type { Language } from '@uspomena/shared';

import en from '../../locales/en/landing.json';
import ru from '../../locales/ru/landing.json';
import sr from '../../locales/sr/landing.json';

/**
 * UC-01 landing copy, ported from the demo. Imported only by the server landing page (not an i18next
 * namespace) so it never ships to guest pages. The product drops the demo
 * credentials and the cut "custom design" / poster-print mentions (SPEC "cut features").
 */
export type LandingCopy = typeof sr;
export const LANDING: Record<Language, LandingCopy> = { sr, en, ru };
