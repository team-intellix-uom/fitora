import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { formatDuration } from '../components/VisitList';

// Lazy route: load the page module once so a cold import can't eat the
// findBy* timeout of the first test.
beforeAll(async () => {
  await import('./PortalHistoryPage');
}, 30_000);

const PAGE_READY_TIMEOUT_MS = 5_000;

async function renderHistory() {
  const ui = renderApp({ route: '/portal/history', user: 'MEMBER' });
  await screen.findByRole('heading', { name: 'History' }, { timeout: PAGE_READY_TIMEOUT_MS });
  return ui;
}

describe('PortalHistoryPage', () => {
  it('lists my 5 visits, newest first, with the open one marked', async () => {
    await renderHistory();
    const list = await screen.findByRole('list', { name: 'My visits' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(5);
    expect(within(items[0]!).getByText('Still in the gym')).toBeInTheDocument();
    expect(within(items[1]!).getByText('1 h 15 min')).toBeInTheDocument();
    expect(within(list).getAllByText('Nugegoda')).toHaveLength(1);
  });

  it('shows the loading state first', async () => {
    renderApp({ route: '/portal/history', user: 'MEMBER' });
    expect(
      await screen.findByText('Loading visits', undefined, { timeout: PAGE_READY_TIMEOUT_MS }),
    ).toBeInTheDocument();
  });

  it('shows an empty state when there are no visits', async () => {
    server.use(
      http.get(apiUrl('/me/attendance'), () =>
        HttpResponse.json({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 }),
      ),
    );
    await renderHistory();
    expect(await screen.findByText('No visits yet')).toBeInTheDocument();
  });

  it('shows an error with retry when loading fails', async () => {
    server.use(
      http.get(apiUrl('/me/attendance'), () => HttpResponse.json({}, { status: 500 }), {
        once: true,
      }),
    );
    const { user } = await renderHistory();
    expect(await screen.findByText("We couldn't load your visits.")).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('list', { name: 'My visits' })).toBeInTheDocument();
  });
});

describe('formatDuration', () => {
  it.each([
    ['2026-10-01T01:00:00Z', '2026-10-01T01:45:00Z', '45 min'],
    ['2026-10-01T01:00:00Z', '2026-10-01T02:00:00Z', '1 h'],
    ['2026-10-01T01:00:00Z', '2026-10-01T02:30:00Z', '1 h 30 min'],
  ])('%s to %s is %s', (from, to, expected) => {
    expect(formatDuration(from, to)).toBe(expected);
  });
});
