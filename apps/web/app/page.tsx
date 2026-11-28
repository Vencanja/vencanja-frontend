import Link from 'next/link';
import type { CSSProperties } from 'react';

import { ApiHealth } from '@/components/ApiHealth';
import { Icon } from '@/components/Icon';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { LANDING } from '@/landing/copy';
import { getTranslator } from '@/lib/i18n/server';

const FEATURES = [
  ['mail', 'invitation'],
  ['image', 'photos'],
  ['heart', 'bigAlbum'],
] as const;

/** The demo is deployed separately (M7); its guest example is `/i/demo-jelena`. */
const demoUrl = (process.env.NEXT_PUBLIC_DEMO_URL ?? '').replace(/\/$/, '');

/**
 * UC-01, ported from the demo landing page: "Napravi nalog" leads to signup
 * (UC-77); "Isprobaj demo" and "Pogledaj kao gost" open the separate demo.
 * The demo links are hidden when no demo URL is configured.
 */
export default async function LandingPage() {
  const { locale, t } = await getTranslator();
  const copy = LANDING[locale];
  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh' }}>
      <nav className="landing-nav" aria-label={t('common:nav.mainMenu')}>
        <Link href="/" className="brand">
          Uspomena
        </Link>
        <div className="row">
          <LanguageSwitcher current={locale} label={t('common:language.label')} />
          {demoUrl ? (
            <a href={`${demoUrl}/i/demo-jelena`} className="btn btn-ghost">
              {copy.nav.guestInvitation}
            </a>
          ) : null}
          <Link href="/login" className="btn btn-primary">
            {copy.nav.login}
          </Link>
        </div>
      </nav>

      <main>
        <section className="hero">
          <div className="stack" style={{ '--gap': '22px' } as CSSProperties}>
            <p className="eyebrow">{copy.hero.eyebrow}</p>
            <h1>{copy.hero.title}</h1>
            <p style={{ fontSize: 19, color: 'var(--ink-2)', maxWidth: 520 }}>{copy.hero.text}</p>
            <div className="row">
              <Link href="/registracija" className="btn btn-primary btn-lg">
                {copy.hero.createAccount}
              </Link>
              {demoUrl ? (
                <>
                  <a href={demoUrl} className="btn btn-outline btn-lg">
                    {copy.hero.tryDemo}
                  </a>
                  <a href={`${demoUrl}/i/demo-jelena`} className="btn btn-ghost btn-lg">
                    {copy.hero.viewAsGuest}
                  </a>
                </>
              ) : null}
            </div>
            {process.env.NODE_ENV !== 'production' ? <ApiHealth /> : null}
          </div>
          <div className="hero-art" aria-hidden="true">
            <div
              style={{
                width: 300,
                borderRadius: 28,
                overflow: 'hidden',
                boxShadow: 'var(--shadow)',
                background: '#FBF8F2',
                transform: 'rotate(-2deg)',
              }}
            >
              <div
                style={{ background: 'var(--green)', color: '#F6F3EE', padding: '40px 24px', textAlign: 'center' }}
                className="stack"
              >
                <span className="eyebrow" style={{ color: 'var(--champagne)' }}>
                  {copy.art.invitationFor}: Jelena i Nikola
                </span>
                <span className="serif" style={{ fontSize: 46, lineHeight: 1 }}>
                  Ana <i style={{ color: 'var(--champagne)' }}>&amp;</i> Marko
                </span>
                <span className="xs" style={{ letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                  {copy.art.date}
                </span>
              </div>
              <div style={{ padding: 20 }} className="stack">
                <div className="row" style={{ '--gap': '8px' } as CSSProperties}>
                  <span className="btn btn-primary btn-sm grow">{copy.art.yes}</span>
                  <span className="btn btn-outline btn-sm grow">{copy.art.no}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                  {['#C9B48E', '#9DB09A', '#C49A8C'].map((color) => (
                    <span key={color} style={{ aspectRatio: '1', borderRadius: 8, background: color }} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="features" aria-label={copy.features.label}>
          {FEATURES.map(([icon, key]) => (
            <div key={key} className="card stack" style={{ '--gap': '10px' } as CSSProperties}>
              <span
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: 'var(--surface-2)',
                  display: 'grid',
                  placeItems: 'center',
                  color: 'var(--gold)',
                }}
              >
                <Icon name={icon} />
              </span>
              <h3>{copy.features[key].title}</h3>
              <p className="muted">{copy.features[key].text}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
