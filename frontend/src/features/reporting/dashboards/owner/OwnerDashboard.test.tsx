import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { ATLAS_NUGEGODA_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

import { addDays, colomboToday, startOfMonth } from '../../dates';
import type { DashboardResponse, Metric } from '../../types';

import { OwnerDashboard } from './OwnerDashboard';

const EMPTY: DashboardResponse = { metrics: [], series: [], warnings: [] };

/** Records every owner dashboard request's query. */
function spyOnOwnerDashboard(): Array<Record<string, string>> {
  const seen: Array<Record<string, string>> = [];
  server.use(
    http.get(apiUrl('/dashboards/owner'), ({ request }) => {
      seen.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json(EMPTY);
    }),
  );
  return seen;
}

function renderDashboard(route = '/app/dashboard') {
  return renderWithProviders(<OwnerDashboard />, { route, user: 'OWNER' });
}

const today = colomboToday();

describe('OwnerDashboard: data + filters', () => {
  it('loads this month for all branches, then refetches when a filter changes', async () => {
    const seen = spyOnOwnerDashboard();
    const { user } = renderDashboard();

    await waitFor(() => expect(seen.at(-1)).toEqual({ from: startOfMonth(today), to: today }));

    await user.selectOptions(screen.getByLabelText('Date range'), '7d');
    await waitFor(() => expect(seen.at(-1)).toEqual({ from: addDays(today, -6), to: today }));

    await user.selectOptions(screen.getByLabelText('Branch'), ATLAS_NUGEGODA_BRANCH_ID);
    await waitFor(() =>
      expect(seen.at(-1)).toEqual({
        from: addDays(today, -6),
        to: today,
        branchId: ATLAS_NUGEGODA_BRANCH_ID,
      }),
    );
  });

  it('shows an error with Retry, and Retry refetches', async () => {
    let calls = 0;
    server.use(
      http.get(apiUrl('/dashboards/owner'), () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ title: 'Boom' }, { status: 500 })
          : HttpResponse.json(EMPTY);
      }),
    );
    const { user } = renderDashboard();

    await user.click(await screen.findByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(calls).toBe(2));
    await waitFor(() =>
      expect(screen.queryByText('Could not load the dashboard')).not.toBeInTheDocument(),
    );
  });
});

/** Replies with these metrics (and their warnings) for every owner request. */
function serveOwner(metrics: Metric[], warnings: DashboardResponse['warnings'] = []) {
  server.use(
    http.get(apiUrl('/dashboards/owner'), () =>
      HttpResponse.json({ metrics, series: [], warnings } satisfies DashboardResponse),
    ),
  );
}

describe('OwnerDashboard: KPI row', () => {
  it('renders every owner KPI from the mock, in README order', async () => {
    renderDashboard();

    const row = await screen.findByRole('list', { name: 'Key figures' });
    const cards = within(row).getAllByRole('listitem');
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual([
      'Active members',
      'New members',
      'Revenue',
      'Visits',
      'Expiring in 30 days',
      'Lead conversion rate',
    ]);
    expect(within(row).getByRole('listitem', { name: 'Revenue' })).toHaveTextContent(
      /LKR [\d,]+\.00/,
    );
  });

  it('shows "Unavailable" with the warning for a null metric, never 0', async () => {
    renderDashboard();

    const card = await screen.findByRole('listitem', { name: 'Lead conversion rate' });
    expect(card).toHaveTextContent('Unavailable');
    expect(card).toHaveTextContent(
      'Lead conversion rate is unavailable: lead data could not be loaded.',
    );
    // A missing number must never read as zero.
    expect(card).not.toHaveTextContent(/\b0\b/);
    expect(card).not.toHaveTextContent('vs previous period');
  });

  it('shows the change vs the previous period', async () => {
    serveOwner([
      {
        key: 'active_members',
        label: 'Active members',
        unit: 'count',
        value: 110,
        previousValue: 100,
      },
      { key: 'revenue', label: 'Revenue', unit: 'LKR', value: 75_000, previousValue: 100_000 },
      { key: 'new_members', label: 'New members', unit: 'count', value: 5, previousValue: 0 },
    ]);
    renderDashboard();

    expect(await screen.findByRole('listitem', { name: 'Active members' })).toHaveTextContent(
      '10% vs previous period',
    );
    expect(screen.getByRole('listitem', { name: 'Revenue' })).toHaveTextContent(
      '25% vs previous period',
    );
    // No sensible percentage from 0.
    expect(screen.getByRole('listitem', { name: 'New members' })).not.toHaveTextContent(
      'vs previous period',
    );
  });

  it('shows skeleton cards while loading', () => {
    spyOnOwnerDashboard();
    renderDashboard();
    expect(screen.getByLabelText('Loading key figures')).toBeInTheDocument();
  });
});

/** The chart cards exist (as skeletons) before the data arrives; wait for the KPI row. */
const waitForData = () => screen.findByRole('list', { name: 'Key figures' });

describe('OwnerDashboard: charts', () => {
  it('draws the revenue trend from revenue_daily, one bar per day', async () => {
    renderDashboard('/app/dashboard?range=7d');
    await waitForData();

    const card = await screen.findByRole('region', { name: 'Revenue' });
    const table = within(card).getByRole('table', { name: 'Revenue per day' });
    // Header row + one row per day of the last 7 days.
    expect(within(table).getAllByRole('row')).toHaveLength(8);
    expect(table).toHaveTextContent(/LKR [\d,]+\.00/);
  });

  it('shows "No data yet" for series the response does not have', async () => {
    renderDashboard();
    await waitForData();

    for (const title of ['Check-ins by hour', 'New members vs conversions']) {
      const card = await screen.findByRole('region', { name: title });
      expect(card).toHaveTextContent('No data yet');
      expect(within(card).queryByRole('table')).not.toBeInTheDocument();
    }
  });

  it('draws new members and conversions together, with a legend', async () => {
    server.use(
      http.get(apiUrl('/dashboards/owner'), () =>
        HttpResponse.json({
          metrics: [],
          warnings: [],
          series: [
            {
              key: 'new_members_daily',
              label: 'New members',
              points: [
                { x: '2026-10-26', y: 3 },
                { x: '2026-10-27', y: 5 },
              ],
            },
            {
              key: 'conversions_daily',
              label: 'Conversions',
              points: [
                { x: '2026-10-26', y: 1 },
                { x: '2026-10-27', y: 2 },
              ],
            },
          ],
        } satisfies DashboardResponse),
      ),
    );
    renderDashboard();
    await waitForData();

    const card = screen.getByRole('region', { name: 'New members vs conversions' });
    expect(within(card).getByRole('list', { name: 'Legend' })).toHaveTextContent(
      'New membersConversions',
    );
    const rows = within(within(card).getByRole('table')).getAllByRole('row');
    expect(rows[2]).toHaveTextContent('27 Oct52');
  });
});

describe('OwnerDashboard: lists + states', () => {
  it('links each list to the module that owns it', async () => {
    renderDashboard();
    await waitForData();

    const links = {
      'Upcoming sessions': ['View schedule', '/app/classes'],
      'Expiring memberships': ['View memberships', '/app/memberships'],
      'Overdue follow-ups': ['View leads', '/app/leads'],
    } as const;
    for (const [title, [label, href]] of Object.entries(links)) {
      const card = screen.getByRole('region', { name: title });
      expect(within(card).getByRole('link', { name: label })).toHaveAttribute('href', href);
    }
  });

  it('uses the expiring_30d count while the expiring list is missing', async () => {
    renderDashboard();
    await waitForData();

    expect(screen.getByRole('region', { name: 'Expiring memberships' })).toHaveTextContent(
      /[\d,]+ memberships expire in the next 30 days/,
    );
  });

  it('shows an empty dashboard when there are no numbers, but keeps the module links', async () => {
    spyOnOwnerDashboard();
    renderDashboard();

    expect(await screen.findByText('No numbers for this range yet')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Key figures' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Revenue' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View memberships' })).toBeInTheDocument();
  });
});
