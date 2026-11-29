import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PRIVACY, TERMS } from '../src/legal/content';
import { LegalPage } from '../src/legal/LegalPage';

/** UC-87 drafts: the same structure in every language and the facts SPEC requires. */
const text = (document: (typeof PRIVACY)['sr']) =>
  document.sections.flatMap((section) => [section.heading, ...section.paragraphs]).join(' ');

describe('legal pages (UC-87)', () => {
  it('have the same sections in sr, en and ru', () => {
    for (const docs of [PRIVACY, TERMS]) {
      expect(docs.en.sections).toHaveLength(docs.sr.sections.length);
      expect(docs.ru.sections).toHaveLength(docs.sr.sections.length);
    }
  });

  it.each(['sr', 'en', 'ru'] as const)(
    'privacy (%s) names the processors, the retention, the warning and no analytics',
    (lang) => {
      const body = text(PRIVACY[lang]);
      for (const processor of ['Supabase', 'Vercel', 'Resend']) expect(body).toContain(processor);
      expect(body).toMatch(/3/);
      expect(body).toMatch(/30/);
      expect(body).toMatch(/ZZPL/);
      expect(body).toMatch(/GDPR/);
      // Lean scope: no analytics is used.
      expect(body).toMatch(
        { sr: /Ne koristimo analitiku/, en: /We use no visit analytics/, ru: /не используем аналитику/ }[lang],
      );
      // The controller identity is a visible placeholder until the owner fills it in (Q3).
      expect(body).toMatch(/\[[^\]]+\]/);
    },
  );

  it('renders the document with a link to the other one', () => {
    render(<LegalPage document={PRIVACY.sr} other={{ href: '/uslovi', label: 'Uslovi korišćenja' }} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Politika privatnosti' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Analitika i kolačići' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Uslovi korišćenja' })).toHaveAttribute('href', '/uslovi');
  });
});
