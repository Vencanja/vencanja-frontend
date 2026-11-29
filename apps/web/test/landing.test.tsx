import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getLocale } from '../src/lib/i18n/locale';

vi.mock('../src/lib/i18n/locale', () => ({ getLocale: vi.fn(async () => 'sr') }));

const renderLanding = async () => {
  vi.resetModules();
  const { default: LandingPage } = await import('../app/page');
  render(await LandingPage());
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(getLocale).mockResolvedValue('sr');
});

describe('landing page (UC-01)', () => {
  it('renders the Serbian hero with "Napravi nalog" and no cut features or demo credentials', async () => {
    await renderLanding();
    expect(screen.getByRole('heading', { level: 1, name: 'Album koji prave vaši gosti.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Napravi nalog' })).toHaveAttribute('href', '/registracija');
    expect(screen.getByRole('link', { name: 'Prijava' })).toHaveAttribute('href', '/login');
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(3);
    expect(screen.queryByText('Ili potpuno unikatno')).not.toBeInTheDocument();
    expect(screen.queryByText(/poster/)).not.toBeInTheDocument();
    expect(screen.queryByText(/demo123|admin123/)).not.toBeInTheDocument();
    // No demo URL configured: the demo links are hidden.
    expect(screen.queryByRole('link', { name: 'Isprobaj demo' })).not.toBeInTheDocument();
  });

  it('links "Isprobaj demo" and the guest example to the separate demo, in the cookie language', async () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_URL', 'https://demo.uspomena.test/');
    vi.mocked(getLocale).mockResolvedValue('en');
    await renderLanding();
    expect(screen.getByRole('heading', { level: 1, name: 'An album made by your guests.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute('href', '/registracija');
    expect(screen.getByRole('link', { name: 'Try the demo' })).toHaveAttribute('href', 'https://demo.uspomena.test');
    expect(screen.getByRole('link', { name: 'View as a guest' })).toHaveAttribute(
      'href',
      'https://demo.uspomena.test/i/demo-jelena',
    );
  });
});
