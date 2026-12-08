import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

import { dashboardKeys, useDashboard } from './api';
import type { DashboardFilters, DashboardResponse, DashboardRole } from './types';

const EMPTY: DashboardResponse = { metrics: [], series: [], warnings: [] };

/** Records every dashboard request and answers with an empty dashboard. */
function spyOnDashboards(): URL[] {
  const seen: URL[] = [];
  server.use(
    http.get(apiUrl('/dashboards/:role'), ({ request }) => {
      seen.push(new URL(request.url));
      return HttpResponse.json(EMPTY);
    }),
  );
  return seen;
}

function Probe({ role, filters }: { role: DashboardRole; filters?: DashboardFilters }) {
  const { isSuccess } = useDashboard(role, filters);
  return <p>{isSuccess ? 'loaded' : 'loading'}</p>;
}

async function renderDashboard(role: DashboardRole, filters?: DashboardFilters) {
  const ui = renderWithProviders(<Probe role={role} filters={filters} />);
  await screen.findByText('loaded');
  return ui;
}

describe('useDashboard', () => {
  it('calls GET /dashboards/{role} with from, to and branchId', async () => {
    const seen = spyOnDashboards();
    await renderDashboard('owner', {
      from: '2026-10-01',
      to: '2026-10-07',
      branchId: ATLAS_COLOMBO_BRANCH_ID,
    });

    expect(seen).toHaveLength(1);
    const url = seen[0]!;
    expect(url.pathname).toBe('/api/v1/dashboards/owner');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      from: '2026-10-01',
      to: '2026-10-07',
      branchId: ATLAS_COLOMBO_BRANCH_ID,
    });
  });

  it('leaves out filters that are not set (all branches)', async () => {
    const seen = spyOnDashboards();
    await renderDashboard('finance', { from: '2026-10-01', to: '2026-10-27' });

    expect(seen[0]!.pathname).toBe('/api/v1/dashboards/finance');
    expect(seen[0]!.searchParams.has('branchId')).toBe(false);
    expect(seen[0]!.searchParams.get('from')).toBe('2026-10-01');
  });

  it('caches by role and filters', async () => {
    spyOnDashboards();
    const filters = { from: '2026-10-01', to: '2026-10-07' };
    const { queryClient } = await renderDashboard('trainer', filters);

    const key = dashboardKeys.dashboard('trainer', { ...filters, branchId: undefined });
    expect(key).toEqual(expect.arrayContaining(['trainer', { ...filters, branchId: undefined }]));
    expect(queryClient.getQueryData(key)).toEqual(EMPTY);
  });
});
