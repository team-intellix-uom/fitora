import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { tokenStore } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';
import { ATLAS_COLOMBO_BRANCH_ID, ATLAS_NUGEGODA_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

import { summariseSeries } from '../../components/chartTheme';
import { colomboToday, startOfMonth } from '../../dates';
import { stubResizeObserver } from '../../testUtils';
import type { DashboardResponse, Metric } from '../../types';

import { ReceptionDashboard } from './ReceptionDashboard';

stubResizeObserver();

const count = (key: string, label: string, value: number | null): Metric => ({
  key,
  label,
  unit: 'count',
  value,
  previousValue: value,
});

const DATA: DashboardResponse = {
  metrics: [
    count('checkins_today', 'Check-ins today', 42),
    count('occupancy_now', 'Inside now', 17),
    count('visits_period', 'Visits', 980),
    count('expiring_7d', 'Expiring in 7 days', 9),
    count('followups_due', 'Lead follow-ups due', 6),
    count('class_bookings_today', 'Class bookings today', null),
  ],
  series: [
    {
      key: 'checkins_by_hour',
      label: 'Check-ins by hour',
      points: [
        { x: '06:00', y: 30 },
        { x: '07:00', y: 55 },
        { x: '08:00', y: 20 },
      ],
    },
  ],
  warnings: [{ key: 'class_bookings_today', message: 'Class bookings are unavailable.' }],
};

/** Serves DATA and records every reception request's query. */
function serveReception(): Array<Record<string, string>> {
  const seen: Array<Record<string, string>> = [];
  server.use(
    http.get(apiUrl('/dashboards/reception'), ({ request }) => {
      seen.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json(DATA);
    }),
  );
  return seen;
}

function renderDashboard(route = '/app/reception') {
  // The CRM mocks (Follow-ups due card) read the caller from the token.
  const user = createMockUser('RECEPTIONIST');
  tokenStore.set(`mock.${user.id}`);
  return renderWithProviders(<ReceptionDashboard />, { route, user });
}

const card = (label: string) => screen.getByText(label).closest('li')!;

describe('ReceptionDashboard', () => {
  it('shows the five reception KPIs with their values, in order', async () => {
    serveReception();
    renderDashboard();

    const list = await screen.findByRole('list', { name: 'Key figures' });
    const cards = within(list).getAllByRole('listitem');
    expect(cards).toHaveLength(5);
    const labels = ['Check-ins today', 'Inside now', 'Visits', 'Expiring in 7 days'];
    [...labels, 'Lead follow-ups due'].forEach((label, i) =>
      expect(cards[i]).toHaveTextContent(label),
    );
    expect(card('Check-ins today')).toHaveTextContent('42');
    expect(card('Inside now')).toHaveTextContent('17');
    expect(card('Visits')).toHaveTextContent('980');
    expect(card('Expiring in 7 days')).toHaveTextContent('9');
    expect(card('Lead follow-ups due')).toHaveTextContent('6');
    expect(screen.queryByText('Class bookings today')).not.toBeInTheDocument();
  });

  it('shows busy hours with a text summary of the chart', async () => {
    serveReception();
    renderDashboard();

    const region = await screen.findByRole('region', { name: 'Busy hours' });
    const summary = summariseSeries(DATA.series, 'count');
    await waitFor(() => expect(region).toHaveTextContent(summary));
  });

  it('shows the Expiring soon and Follow-ups due lists', async () => {
    serveReception();
    renderDashboard();

    const expiring = await screen.findByRole('region', { name: 'Expiring soon' });
    await waitFor(() =>
      expect(expiring).toHaveTextContent('9 memberships expire in the next 7 days.'),
    );
    const followUps = screen.getByRole('region', { name: 'Follow-ups due' });
    expect(await within(followUps).findByText('Nimali Perera')).toBeInTheDocument();
  });

  it('loads this month for the receptionist’s own branch, ignoring a branchId in the URL', async () => {
    const seen = serveReception();
    renderDashboard(`/app/reception?branchId=${ATLAS_NUGEGODA_BRANCH_ID}`);

    const today = colomboToday();
    await waitFor(() =>
      expect(seen.at(-1)).toEqual({
        from: startOfMonth(today),
        to: today,
        branchId: ATLAS_COLOMBO_BRANCH_ID,
      }),
    );
    expect(seen.every((q) => q.branchId === ATLAS_COLOMBO_BRANCH_ID)).toBe(true);
    expect(screen.queryByLabelText('Branch')).not.toBeInTheDocument();
  });

  it('shows the mock numbers from the reception mock API', async () => {
    renderDashboard();
    const list = await screen.findByRole('list', { name: 'Key figures' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(5);
    expect(within(list).getByText('Check-ins today')).toBeInTheDocument();
  });

  it('shows an error with Try again, and Try again refetches', async () => {
    let calls = 0;
    server.use(
      http.get(apiUrl('/dashboards/reception'), () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ title: 'Boom' }, { status: 500 })
          : HttpResponse.json(DATA);
      }),
    );
    const { user } = renderDashboard();

    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('list', { name: 'Key figures' })).toBeInTheDocument();
    expect(calls).toBe(2);
  });
});
