'use client';

import type { ReactNode } from 'react';

import { PhoneRequiredModal, type PhoneRequiredCopy } from '@/components/PhoneRequiredModal';
import { WorkspaceShell } from '@/components/WorkspaceShell';

/**
 * Organizer shell: workspace sidebar, sign-out and the UC-07 phone gate.
 */
export function AppShell({
  children,
  nav,
  hasPhone,
  logoutLabel,
  menuLabel,
  closeLabel,
  phoneCopy,
}: {
  children: ReactNode;
  nav: {
    dashboard: string;
    guests: string;
    invitation: string;
    photos: string;
    bigAlbum: string;
    customDesign?: string;
    settings: string;
  };
  hasPhone: boolean;
  logoutLabel: string;
  menuLabel?: string;
  closeLabel?: string;
  phoneCopy: PhoneRequiredCopy;
}) {
  return (
    <>
      <WorkspaceShell
        nav={[
          { href: '/app', label: nav.dashboard },
          { href: '/app/gosti', label: nav.guests },
          { href: '/app/pozivnica', label: nav.invitation },
          { href: '/app/fotografije', label: nav.photos },
          { href: '/app/veliki-album', label: nav.bigAlbum },
          ...(nav.customDesign ? [{ href: '/app/custom-dizajn', label: nav.customDesign }] : []),
          { href: '/app/podesavanja', label: nav.settings },
        ]}
        logoutLabel={logoutLabel}
        menuLabel={menuLabel}
        closeLabel={closeLabel}
      >
        {children}
      </WorkspaceShell>
      {hasPhone ? null : <PhoneRequiredModal copy={phoneCopy} />}
    </>
  );
}
