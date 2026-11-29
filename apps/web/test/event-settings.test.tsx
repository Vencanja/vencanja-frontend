import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EventSettings } from '../src/features/settings/EventSettings';
import { apiFetch } from '../src/lib/diagnostics/api';
import { LocaleProvider } from '../src/lib/i18n/client';

vi.mock('../src/lib/diagnostics/api', () => ({ apiFetch: vi.fn() }));
const mockedFetch = vi.mocked(apiFetch);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const wedding = {
  id: 'event-1',
  slug: 'ana-i-marko',
  city: 'Beograd',
  date: '2027-06-12',
  settings: {
    autoApprovePhotos: false,
    allowGeneralUpload: true,
    galleryOpen: 'after_wedding',
    galleryManualOpen: false,
    galleryViaQr: true,
  },
};

const renderSettings = () =>
  render(
    <LocaleProvider locale="sr">
      <EventSettings origin="https://uspomena.test" />
    </LocaleProvider>,
  );

beforeEach(() => {
  mockedFetch.mockReset();
});

describe('EventSettings (UC-54 – UC-56)', () => {
  it('loads the event, edits photo and gallery options and saves them with PATCH', async () => {
    const bodies: unknown[] = [];
    mockedFetch.mockImplementation(async (url: string, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'PATCH') {
        const body = JSON.parse(String(init?.body)) as { slug: string; city: string; settings: object };
        bodies.push({ url, body });
        return json({ wedding: { ...wedding, slug: body.slug, city: body.city, settings: body.settings } });
      }
      return json({ wedding });
    });
    renderSettings();

    const slug = await screen.findByLabelText(/Adresa venčanja/);
    expect(slug).toHaveValue('ana-i-marko');
    expect(screen.getByTestId('qr-upload-link')).toHaveTextContent('https://uspomena.test/w/ana-i-marko/upload');
    // The after-wedding hint shows the next day, without a doubled final dot.
    expect(screen.getByText('Automatski 13. jun 2027.')).toBeInTheDocument();
    expect(screen.getByTestId('gallery-state')).toHaveTextContent('zatvorena');
    expect(screen.queryByLabelText('Galerija je otvorena za goste')).not.toBeInTheDocument();

    await userEvent.clear(slug);
    await userEvent.type(slug, 'ana-marko-2027');
    expect(screen.getByTestId('qr-upload-link')).toHaveTextContent('/w/ana-marko-2027/upload');
    await userEvent.click(screen.getByLabelText(/Automatski odobri nove fotografije/));
    await userEvent.click(screen.getByLabelText(/Dozvoli slanje preko QR koda/));
    await userEvent.click(screen.getByLabelText(/Ručno/));
    await userEvent.click(screen.getByLabelText('Galerija je otvorena za goste'));
    expect(screen.getByTestId('gallery-state')).toHaveTextContent('otvorena');
    await userEvent.click(screen.getByLabelText(/Galerija se vidi i preko QR linka/));

    await userEvent.click(screen.getByRole('button', { name: 'Sačuvaj' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Podešavanja su sačuvana');
    expect(bodies).toEqual([
      {
        url: '/api/weddings/event-1',
        body: {
          slug: 'ana-marko-2027',
          city: 'Beograd',
          settings: {
            autoApprovePhotos: true,
            allowGeneralUpload: false,
            galleryOpen: 'manual',
            galleryManualOpen: true,
            galleryViaQr: false,
          },
        },
      },
    ]);
  });

  it('opens the gallery immediately with "Odmah"', async () => {
    mockedFetch.mockResolvedValue(json({ wedding }));
    renderSettings();
    await userEvent.click(await screen.findByLabelText(/Odmah/));
    expect(screen.getByTestId('gallery-state')).toHaveTextContent('otvorena');
  });

  it('shows the API validation error (for example a taken address) and keeps the form', async () => {
    mockedFetch.mockImplementation(async (_url: string, init?: RequestInit) =>
      (init?.method ?? 'GET') === 'PATCH'
        ? json({ message: 'Ova adresa je već zauzeta.', code: 'slugTaken' }, 422)
        : json({ wedding }),
    );
    renderSettings();
    const slug = await screen.findByLabelText(/Adresa venčanja/);
    await userEvent.clear(slug);
    await userEvent.type(slug, 'zauzeta');
    await userEvent.click(screen.getByRole('button', { name: 'Sačuvaj' }));
    expect(await screen.findByText('Ova adresa je već zauzeta.')).toBeInTheDocument();
    expect(slug).toHaveValue('zauzeta');
  });

  it('reports a failed load', async () => {
    mockedFetch.mockResolvedValue(json({ message: 'Greška' }, 500));
    renderSettings();
    await waitFor(() => expect(screen.getByText('Greška')).toBeInTheDocument());
  });
});
