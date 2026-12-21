import { screen, waitFor, within } from '@testing-library/react';

import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { addDays, colomboToday } from '../dates';

beforeAll(async () => {
  await import('./AttendancePage');
}, 30_000);

const PAGE_READY_TIMEOUT_MS = 5_000;
/** The search box debounces (300 ms) before refetching; under a full parallel run that can exceed 1 s. */
const SEARCH_RESULTS_TIMEOUT_MS = 5_000;

async function renderAttendance(route = '/app/attendance') {
  const ui = renderApp({ route, user: 'RECEPTIONIST' });
  await screen.findByRole('heading', { name: 'Attendance' }, { timeout: PAGE_READY_TIMEOUT_MS });
  return ui;
}

const bodyRows = () =>
  within(screen.getByRole('table', { name: 'Attendance history' }))
    .getAllByRole('row')
    .slice(1);

describe('AttendancePage — history', () => {
  it('pages through the visits of the selected branch', async () => {
    const { user, router } = await renderAttendance();
    await screen.findByRole('table', { name: 'Attendance history' });

    expect(bodyRows()).toHaveLength(20);
    bodyRows().forEach((row) => expect(row).toHaveTextContent('Colombo'));
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(router.state.location.search).toBe('?page=1'));
    expect(
      await screen.findByText(/^Showing 21–40 of \d+$/, undefined, {
        timeout: PAGE_READY_TIMEOUT_MS,
      }),
    ).toBeInTheDocument();
  });

  it('filters by method and resets to the first page', async () => {
    const { user, router } = await renderAttendance('/app/attendance?page=1');
    await screen.findByRole('table', { name: 'Attendance history' });

    await user.selectOptions(screen.getByLabelText('Method'), 'MANUAL');
    await waitFor(() => bodyRows().forEach((row) => expect(row).toHaveTextContent('Manual')));
    expect(router.state.location.search).toBe('?method=MANUAL');
  });

  it('searches by member name', async () => {
    const { user } = await renderAttendance();
    await screen.findByRole('table', { name: 'Attendance history' });

    await user.type(screen.getByLabelText('Search'), 'Hasini');
    await waitFor(
      () => bodyRows().forEach((row) => expect(row).toHaveTextContent('Hasini Weerasinghe')),
      { timeout: SEARCH_RESULTS_TIMEOUT_MS },
    );
  });

  it('shows an empty state for a range with no visits', async () => {
    const future = addDays(colomboToday(), 30);
    await renderAttendance(`/app/attendance?from=${future}`);
    expect(await screen.findByText('No visits match these filters')).toBeInTheDocument();
  });

  it('flags a date range that ends before it starts', async () => {
    await renderAttendance('/app/attendance?from=2026-10-10&to=2026-10-01');
    expect(await screen.findByText("'To' must be on or after 'From'")).toBeInTheDocument();
  });

  it('exports the filtered visits as CSV', async () => {
    const requested: string[] = [];
    const onRequest = ({ request }: { request: Request }) => {
      requested.push(request.url);
    };
    server.events.on('request:start', onRequest);
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:attendance');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    try {
      const { user } = await renderAttendance('/app/attendance?method=QR&from=2026-10-01');
      await user.click(screen.getByRole('button', { name: 'Export CSV' }));

      expect(await screen.findByText('Attendance exported')).toBeInTheDocument();
      const exportUrl = new URL(requested.find((u) => u.includes('/visits/export'))!);
      expect(exportUrl.searchParams.get('method')).toBe('QR');
      expect(exportUrl.searchParams.get('from')).toBe('2026-10-01');
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(click).toHaveBeenCalledTimes(1);
    } finally {
      server.events.removeListener('request:start', onRequest);
      click.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});

describe('AttendancePage — daily summary', () => {
  it('shows totals and check-ins by hour for a day', async () => {
    const yesterday = addDays(colomboToday(), -1);
    const { user, router } = await renderAttendance();

    await user.click(screen.getByRole('tab', { name: 'Daily summary' }));
    expect(router.state.location.search).toBe('?view=summary');
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull();

    const date = screen.getByLabelText('Date');
    await user.clear(date);
    await user.type(date, yesterday);

    const hours = await screen.findByRole('list', { name: 'Check-ins by hour' });
    expect(within(hours).getAllByRole('listitem')).toHaveLength(18);
    // KPI label sits in the card's header row (label + icon); the value is in the card.
    const kpiCard = (label: string) => screen.getByText(label).parentElement!.parentElement;
    expect(kpiCard('Visits')).toHaveTextContent(/Visits\d+/);
    expect(kpiCard('Busiest hour')).toHaveTextContent(/\d{2}:00/);
  });
});
