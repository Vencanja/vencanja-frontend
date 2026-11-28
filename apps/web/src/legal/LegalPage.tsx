import Link from 'next/link';
import type { CSSProperties } from 'react';

import type { LegalDocument } from './content';

/** Server-rendered legal document (UC-87). */
export function LegalPage({ document, other }: { document: LegalDocument; other: { href: string; label: string } }) {
  return (
    <main
      className="stack"
      style={{ maxWidth: 760, margin: '0 auto', padding: '40px 20px 64px', '--gap': '20px' } as CSSProperties}
    >
      <div className="stack" style={{ '--gap': '6px' } as CSSProperties}>
        <Link href="/" className="brand" style={{ color: 'var(--ink)' }}>
          Uspomena
        </Link>
        <h1 style={{ fontSize: 34 }}>{document.title}</h1>
        <p className="xs muted">{document.updated}</p>
      </div>
      {document.sections.map((section) => (
        <section key={section.heading} className="stack" style={{ '--gap': '8px' } as CSSProperties}>
          <h2 style={{ fontSize: 22 }}>{section.heading}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} style={{ color: 'var(--ink-2)', lineHeight: 1.6 }}>
              {paragraph}
            </p>
          ))}
        </section>
      ))}
      <Link href={other.href} className="small">
        {other.label}
      </Link>
    </main>
  );
}
