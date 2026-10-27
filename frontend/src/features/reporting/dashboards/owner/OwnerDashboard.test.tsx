import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { ATLAS_NUGEGODA_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

import { addDays, colomboToday, startOfMonth } from '../../dates';
import type { DashboardResponse } from '../../types';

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

  it('shows the mock numbers', async () => {
    renderDashboard();
    expect(await screen.findByText('Active members')).toBeInTheDocument();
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
