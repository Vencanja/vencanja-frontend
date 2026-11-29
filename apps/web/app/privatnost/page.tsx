import type { Metadata } from 'next';

import { PRIVACY } from '@/legal/content';
import { LegalPage } from '@/legal/LegalPage';
import { getTranslator } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getTranslator();
  return { title: `${PRIVACY[locale].title} · Uspomena` };
}

/** UC-87: privacy policy in the cookie language (draft until legal review). */
export default async function PrivacyRoute() {
  const { locale, t } = await getTranslator();
  return <LegalPage document={PRIVACY[locale]} other={{ href: '/uslovi', label: t('common:legal.terms') }} />;
}
