import { fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { useLocation } from 'react-router-dom';

import { ATLAS_COLOMBO_BRANCH_ID, ATLAS_NUGEGODA_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

import { useDashboard } from '../api';
import { addDays, colomboToday, startOfMonth } from '../dates';
import type { DashboardResponse } from '../types';
import { useDashboardFilters } from '../useDashboardFilters';

import { BranchFilter } from './BranchFilter';
import { DateRangeFilter } from './DateRangeFilter';

const EMPTY: DashboardResponse = { metrics: [], series: [], warnings: [] };

/** Records every dashboard request's query. */
function spyOnDashboards(): Array<Record<string, string>> {
  const seen: Array<Record<string, string>> = [];
  server.use(
    http.get(apiUrl('/dashboards/:role'), ({ request }) => {
      seen.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json(EMPTY);
    }),
  );
  return seen;
}

function Dashboard() {
  const { filters } = useDashboardFilters();
  useDashboard('owner', filters);
  const { search } = useLocation();
  return (
    <>
      <DateRangeFilter />
      <BranchFilter />
      <output aria-label="url">{search}</output>
    </>
  );
}

function renderFilters(route = '/app/dashboard') {
  const seen = spyOnDashboards();
  const ui = renderWithProviders(<Dashboard />, { route, user: 'OWNER' });
  const lastQuery = () => seen.at(-1);
  const url = () => screen.getByLabelText('url').textContent;
  return { ...ui, seen, lastQuery, url };
}

const today = colomboToday();

describe('dashboard filters', () => {
  it('starts on This month and all branches', async () => {
    const { lastQuery } = renderFilters();

    await waitFor(() => expect(lastQuery()).toEqual({ from: startOfMonth(today), to: today }));
    expect(screen.getByLabelText('Date range')).toHaveValue('month');
    expect(screen.getByLabelText('Branch')).toHaveValue('');
  });

  it('choosing Last 7 days sends the last 7 days and keeps it in the URL', async () => {
    const { user, lastQuery, url } = renderFilters();

    await user.selectOptions(screen.getByLabelText('Date range'), '7d');

    await waitFor(() => expect(lastQuery()).toEqual({ from: addDays(today, -6), to: today }));
    expect(url()).toBe('?range=7d');
  });

  it('choosing Today sends today only', async () => {
    const { user, lastQuery } = renderFilters();

    await user.selectOptions(screen.getByLabelText('Date range'), 'today');

    await waitFor(() => expect(lastQuery()).toEqual({ from: today, to: today }));
  });

  it('Custom sends the two chosen dates', async () => {
    const { user, lastQuery, url } = renderFilters();

    await user.selectOptions(screen.getByLabelText('Date range'), 'custom');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-09-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-09-15' } });

    await waitFor(() => expect(lastQuery()).toEqual({ from: '2026-09-01', to: '2026-09-15' }));
    expect(url()).toBe('?range=custom&from=2026-09-01&to=2026-09-15');
  });

  it('Custom with To before From shows an error and does not send To', async () => {
    const { lastQuery } = renderFilters('/app/dashboard?range=custom&from=2026-09-15&to=2026-09-01');

    expect(await screen.findByRole('alert')).toHaveTextContent("'To' must be on or after 'From'");
    await waitFor(() => expect(lastQuery()).toEqual({ from: '2026-09-15' }));
  });

  it('choosing a branch sends branchId', async () => {
    const { user, lastQuery, url } = renderFilters();

    await user.selectOptions(screen.getByLabelText('Branch'), ATLAS_NUGEGODA_BRANCH_ID);
    await waitFor(() => expect(lastQuery()?.branchId).toBe(ATLAS_NUGEGODA_BRANCH_ID));
    expect(url()).toBe(`?branchId=${ATLAS_NUGEGODA_BRANCH_ID}`);
  });

  it('choosing All branches sends no branchId', async () => {
    // Start on a branch so "all branches" is not already cached.
    const { user, lastQuery, url } = renderFilters(
      `/app/dashboard?branchId=${ATLAS_NUGEGODA_BRANCH_ID}`,
    );
    await waitFor(() => expect(lastQuery()?.branchId).toBe(ATLAS_NUGEGODA_BRANCH_ID));

    await user.selectOptions(screen.getByLabelText('Branch'), '');
    await waitFor(() => expect(lastQuery()).not.toHaveProperty('branchId'));
    expect(url()).toBe('');
  });

  it('restores the filters from the URL after a refresh', async () => {
    const { lastQuery } = renderFilters(
      `/app/dashboard?range=today&branchId=${ATLAS_COLOMBO_BRANCH_ID}`,
    );

    await waitFor(() =>
      expect(lastQuery()).toEqual({ from: today, to: today, branchId: ATLAS_COLOMBO_BRANCH_ID }),
    );
    expect(screen.getByLabelText('Date range')).toHaveValue('today');
    expect(screen.getByLabelText('Branch')).toHaveValue(ATLAS_COLOMBO_BRANCH_ID);
  });

  it("only lists a receptionist's own branches", () => {
    spyOnDashboards();
    renderWithProviders(<BranchFilter />, { user: 'RECEPTIONIST' });

    const options = screen.getAllByRole('option').map((o) => o.getAttribute('value'));
    expect(options).toEqual(['', ATLAS_COLOMBO_BRANCH_ID]);
  });
});
