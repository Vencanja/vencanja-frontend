'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { PhoneRequiredModal, type PhoneRequiredCopy } from '@/components/PhoneRequiredModal';
import { SignOutButton } from '@/components/auth/SignOutButton';

/**
 * Organizer shell: brand, the six section links, sign-out and the UC-07 phone gate.
 */
export function AppShell({
  children,
  nav,
  hasPhone,
  logoutLabel,
  phoneCopy,
}: {
  children: ReactNode;
  nav: { dashboard: string; guests: string; invitation: string; photos: string; bigAlbum: string; settings: string };
  hasPhone: boolean;
  logoutLabel: string;
  phoneCopy: PhoneRequiredCopy;
}) {
  const pathname = usePathname();
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <header className="card" style={{ borderRadius: 0, borderLeft: 0, borderRight: 0, padding: '14px 20px' }}>
        <div className="row between" style={{ maxWidth: 1040, margin: '0 auto' }}>
          <div className="row" style={{ '--gap': '18px' } as React.CSSProperties}>
            <Link href="/app" className="brand" style={{ color: 'var(--ink)' }}>
              Uspomena
            </Link>
            <nav className="row" style={{ '--gap': '10px' } as React.CSSProperties}>
              {[
                { href: '/app', label: nav.dashboard },
                { href: '/app/gosti', label: nav.guests },
                { href: '/app/pozivnica', label: nav.invitation },
                { href: '/app/fotografije', label: nav.photos },
                { href: '/app/veliki-album', label: nav.bigAlbum },
                { href: '/app/podesavanja', label: nav.settings },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="small"
                  aria-current={pathname === item.href ? 'page' : undefined}
                  style={{ fontWeight: pathname === item.href ? 600 : 400 }}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <SignOutButton label={logoutLabel} />
        </div>
      </header>
      <main style={{ maxWidth: 1040, margin: '0 auto', padding: 24 }}>{children}</main>
      {hasPhone ? null : <PhoneRequiredModal copy={phoneCopy} />}
    </div>
  );
}
