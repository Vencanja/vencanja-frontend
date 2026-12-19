'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { SignOutButton } from '@/components/auth/SignOutButton';

type WorkspaceNavItem = { href: string; label: string };

export function WorkspaceShell({
  children,
  nav,
  logoutLabel,
  menuLabel,
  closeLabel,
}: {
  children: ReactNode;
  nav: WorkspaceNavItem[];
  logoutLabel: string;
  menuLabel?: string;
  closeLabel?: string;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const homeHref = nav[0]?.href ?? '/';

  return (
    <div className="workspace-layout">
      <div className="workspace-mobilebar">
        <Link href={homeHref} className="brand">
          Uspomena
        </Link>
        <button
          type="button"
          className="workspace-menu-toggle"
          aria-label={menuOpen ? closeLabel : menuLabel}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? closeLabel : menuLabel}
        </button>
      </div>
      {menuOpen ? (
        <button
          type="button"
          className="workspace-backdrop"
          aria-label={closeLabel}
          onClick={() => setMenuOpen(false)}
        />
      ) : null}
      <aside className={`workspace-sidebar${menuOpen ? ' workspace-sidebar-open' : ''}`} aria-label={menuLabel}>
        <Link href={homeHref} className="brand" onClick={() => setMenuOpen(false)}>
          Uspomena
        </Link>
        <nav className="workspace-nav">
          {nav.map((item) => {
            const active = pathname === item.href || (item.href !== '/app' && pathname.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                className="workspace-nav-link"
                aria-current={active ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="workspace-sidebar-footer">
          <SignOutButton label={logoutLabel} />
        </div>
      </aside>
      <main className="workspace-content">{children}</main>
    </div>
  );
}
