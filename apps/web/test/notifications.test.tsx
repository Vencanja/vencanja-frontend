import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PhotoNotificationsCard } from '../src/features/notifications/PhotoNotificationsCard';
import { apiFetch } from '../src/lib/diagnostics/api';
import { LocaleProvider } from '../src/lib/i18n/client';

vi.mock('../src/lib/diagnostics/api', () => ({ apiFetch: vi.fn() }));
const mockedFetch = vi.mocked(apiFetch);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const summary = (overrides: Record<string, unknown> = {}) => ({
  galleryOpen: true,
  viaQr: true,
  toSend: 3,
  guestsPending: 2,
  subscribersPending: 1,
  subscribersBlocked: 0,
  alreadySent: 4,
  guestsWithoutEmail: 2,
  sample: {
    to: 'jelena@uspomena.test',
    subject: 'Slike sa venčanja Ana i Marko su spremne',
    intro: 'Dragi Jelena, slike sa našeg venčanja su spremne!',
    button: 'Pogledaj galeriju',
    link: 'https://uspomena.test/i/tok/galerija',
    signature: 'Ana i Marko',
  },
  ...overrides,
});

const guests = [
  {
    id: 'g1',
    name: 'Marija',
    token: 'tokMarija',
    phone: '+381641234567',
    rsvp: { status: 'yes' },
    photoNotify: { email: '' },
  },
  { id: 'g2', name: 'Petar', token: 'tokPetar', phone: '', rsvp: { status: 'pending' }, photoNotify: { email: '' } },
  {
    id: 'g3',
    name: 'Jelena',
    token: 'tokJelena',
    phone: '',
    rsvp: { status: 'yes' },
    photoNotify: { email: 'j@x.test' },
  },
];

/** Routes mocked `apiFetch` calls by URL and method. */
const route = (handler: (url: string, init?: RequestInit) => Response | Promise<Response>) =>
  mockedFetch.mockImplementation(async (...args: unknown[]) =>
    handler(String(args[0]), args[1] as RequestInit | undefined),
  );

const renderCard = () =>
  render(
    <LocaleProvider locale="sr">
      <PhotoNotificationsCard eventId="event-1" partner1="Ana" partner2="Marko" />
    </LocaleProvider>,
  );

beforeEach(() => {
  mockedFetch.mockReset();
});

describe('PhotoNotificationsCard (UC-16, UC-43)', () => {
  it('shows the counts, previews the email and sends, then reports sent and failed', async () => {
    let current = summary();
    route(async (url, init) => {
      if ((init?.method ?? 'GET') === 'POST') {
        current = summary({ toSend: 1, alreadySent: 6, guestsPending: 1, subscribersPending: 0 });
        return json({ sent: 2, failed: 1, sentAt: '2026-11-28T10:00:00.000Z', guestIds: ['g'], subscriberIds: ['s'] });
      }
      expect(url).toBe('/api/weddings/event-1/photo-notifications');
      return json({ summary: current });
    });
    renderCard();

    const card = await screen.findByTestId('photo-notifications');
    expect(within(card).getByText('Galerija otvorena')).toBeInTheDocument();
    expect(card).toHaveTextContent('3 čeka obaveštenje mejlom (1 preko QR)');
    expect(card).toHaveTextContent('4 već obavešteno');

    await userEvent.click(screen.getByRole('button', { name: /Obavesti goste da su slike spremne/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByTestId('notify-to-send')).toHaveTextContent('3');
    const preview = within(dialog).getByTestId('email-preview');
    expect(preview).toHaveTextContent('Za: jelena@uspomena.test');
    expect(preview).toHaveTextContent('Slike sa venčanja Ana i Marko su spremne');
    expect(preview).toHaveTextContent('https://uspomena.test/i/tok/galerija');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Pošalji (3)' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Obaveštenje je poslato na 2 adrese');
    expect(screen.getByText(/1 adresa nije uspela/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(card).toHaveTextContent('6 već obavešteno'));
  });

  it('disables sending while the gallery is closed and when nobody is waiting', async () => {
    mockedFetch.mockResolvedValueOnce(json({ summary: summary({ galleryOpen: false }) }));
    const { unmount } = renderCard();
    expect(await screen.findByText('Galerija zatvorena')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'podešavanjima' })).toHaveAttribute('href', '/app/podesavanja');
    await userEvent.click(screen.getByRole('button', { name: /Obavesti goste/ }));
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('Galerija je trenutno zatvorena');
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Pošalji (3)' })).toBeDisabled();
    unmount();

    mockedFetch.mockResolvedValueOnce(
      json({
        summary: summary({ toSend: 0, guestsPending: 0, subscribersPending: 0, subscribersBlocked: 2, sample: null }),
      }),
    );
    renderCard();
    await userEvent.click(await screen.findByRole('button', { name: /Obavesti goste/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Nema kome da se pošalje' })).toBeDisabled();
    expect(dialog).toHaveTextContent('2 adresa ostavljenih preko QR koda ne dobija mejl');
  });

  it('shares the personal gallery link with guests without email (UC-44)', async () => {
    route((url) => (url.endsWith('/guests') ? json({ guests }) : json({ summary: summary() })));
    renderCard();
    await userEvent.click(await screen.findByRole('button', { name: /WhatsApp \/ Viber/ }));
    const dialog = screen.getByRole('dialog');
    // Coming guests without email by default: Marija only.
    await within(dialog).findByText('Marija');
    expect(within(dialog).queryByText('Petar')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Jelena')).not.toBeInTheDocument();
    const whatsapp = within(dialog).getByRole('link', { name: 'WhatsApp poruka za Marija' });
    expect(whatsapp.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/381641234567\?text=/);
    expect(decodeURIComponent(whatsapp.getAttribute('href') ?? '')).toContain('/i/tokMarija/galerija');
    expect(decodeURIComponent(whatsapp.getAttribute('href') ?? '')).toContain('Dragi Marija');

    await userEvent.click(within(dialog).getByLabelText('Samo oni koji dolaze'));
    expect(within(dialog).getByText('Petar')).toBeInTheDocument();
    expect(within(dialog).getByText('bez telefona – izaberite kontakt u aplikaciji')).toBeInTheDocument();
    await userEvent.type(within(dialog).getByRole('textbox'), 'pet');
    expect(within(dialog).queryByText('Marija')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Viber poruka za Petar' }).getAttribute('href')).toMatch(
      /^viber:\/\/forward\?text=/,
    );
  });
});
