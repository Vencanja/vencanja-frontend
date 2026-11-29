import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DeleteAccount } from '../src/features/settings/DeleteAccount';
import { signOut } from '../src/lib/auth/actions';
import { apiFetch } from '../src/lib/diagnostics/api';
import { LocaleProvider } from '../src/lib/i18n/client';

vi.mock('../src/lib/diagnostics/api', () => ({ apiFetch: vi.fn() }));
vi.mock('../src/lib/auth/actions', () => ({ signOut: vi.fn(async () => undefined) }));
const mockedFetch = vi.mocked(apiFetch);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const renderIt = () =>
  render(
    <LocaleProvider locale="sr">
      <DeleteAccount slug="ana-i-marko" />
    </LocaleProvider>,
  );

beforeEach(() => {
  mockedFetch.mockReset();
  vi.mocked(signOut).mockClear();
});

describe('DeleteAccount (UC-84)', () => {
  it('enables deletion only after the event address is typed, then deletes and signs out', async () => {
    mockedFetch.mockResolvedValue(json({ deleted: true }));
    renderIt();
    await userEvent.click(screen.getByRole('button', { name: 'Obriši nalog' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('ne može da se vrati');
    expect(within(dialog).getByRole('link', { name: 'Preuzmite slike pre brisanja' })).toHaveAttribute(
      'href',
      '/app/fotografije',
    );
    const confirm = within(dialog).getByRole('button', { name: 'Trajno obriši' });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText(/ana-i-marko/), 'ana-i-mark');
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText(/ana-i-marko/), 'o');
    expect(confirm).toBeEnabled();

    await userEvent.click(confirm);
    await vi.waitFor(() => expect(signOut).toHaveBeenCalled());
    expect(mockedFetch).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({ method: 'DELETE', body: JSON.stringify({ confirmSlug: 'ana-i-marko' }) }),
    );
  });

  it('shows the API error and keeps the user signed in', async () => {
    mockedFetch.mockResolvedValue(json({ message: 'Upisana adresa se ne poklapa.', code: 'confirmSlugMismatch' }, 422));
    renderIt();
    await userEvent.click(screen.getByRole('button', { name: 'Obriši nalog' }));
    await userEvent.type(screen.getByLabelText(/ana-i-marko/), 'ana-i-marko');
    await userEvent.click(screen.getByRole('button', { name: 'Trajno obriši' }));
    expect(await screen.findByText(/Brisanje nije uspelo: Upisana adresa se ne poklapa./)).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
  });
});
