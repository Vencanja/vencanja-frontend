import type { Metadata } from 'next';

import { TERMS } from '@/legal/content';
import { LegalPage } from '@/legal/LegalPage';
import { getTranslator } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getTranslator();
  return { title: `${TERMS[locale].title} · Uspomena` };
}

/** UC-87: terms of use in the cookie language (draft until legal review). */
export default async function TermsRoute() {
  const { locale, t } = await getTranslator();
  return <LegalPage document={TERMS[locale]} other={{ href: '/privatnost', label: t('common:legal.privacy') }} />;
}
