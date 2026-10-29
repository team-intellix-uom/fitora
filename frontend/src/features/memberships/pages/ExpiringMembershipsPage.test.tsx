import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID, ATLAS_NUGEGODA_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { signInAs } from '../testUtils';

const ROUTE = '/app/memberships';

async function renderList(route = ROUTE, role: Role = 'OWNER') {
  const result = renderApp({ route, user: signInAs(role) });
  await screen.findByRole('link', { name: 'Piumi Herath' });
  return result;
}

const section = () => within(screen.getByRole('region', { name: 'Expiring memberships' }));
const table = () => within(screen.getByRole('table', { name: 'Expiring memberships' }));
const names = () =>
  table()
    .queryAllByRole('link')
    .map((a) => a.textContent);

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('Expiring memberships', () => {
  it('lists the next 30 days without renewed or pending memberships', async () => {
    await renderList();
    expect(names()).toEqual(
      expect.arrayContaining([
        'Piumi Herath',
        'Nadeesha Fernando',
        'Sanduni Ekanayake',
        'Chathura Silva',
      ]),
    );
    expect(names()).not.toContain('Ishara Rajapaksha');
    expect(names()).not.toContain('Lahiru Wijesinghe');
    expect(screen.getByRole('button', { name: '30 days' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('narrows to 7 days and keeps it in the URL', async () => {
    const { user, router } = await renderList();
    await user.click(screen.getByRole('button', { name: '7 days' }));
    await waitFor(() => expect(names()).not.toContain('Nadeesha Fernando'));
    expect(names()).toContain('Piumi Herath');
    expect(router.state.location.search).toBe('?days=7');
  });

  it('filters by branch and searches by member number', async () => {
    const { user } = await renderList();
    await user.selectOptions(section().getByLabelText('Branch'), ATLAS_NUGEGODA_BRANCH_ID);
    await waitFor(() => expect(names()).toEqual(['Chathura Silva']));

    await user.selectOptions(section().getByLabelText('Branch'), '');
    await user.type(
      screen.getByRole('searchbox', { name: 'Search expiring memberships' }),
      'MEM-000035',
    );
    await waitFor(() => expect(names()).toEqual(['Piumi Herath']));
  });

  it('shows an empty state for no match, and Clear restores the list', async () => {
    const { user } = renderApp({ route: `${ROUTE}?search=zzz`, user: signInAs('OWNER') });
    expect(await screen.findByText('Nothing matches')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    expect(await screen.findByRole('link', { name: 'Piumi Herath' })).toBeInTheDocument();
  });

  it('renews from the row and drops the row', async () => {
    const { user } = await renderList();
    await user.click(screen.getByRole('button', { name: 'Actions for Piumi Herath' }));
    await user.click(screen.getByRole('menuitem', { name: 'Renew' }));

    const dialog = await screen.findByRole('dialog', { name: "Renew Piumi Herath's membership" });
    await waitFor(() =>
      expect(within(dialog).getByLabelText(/^Plan/)).toHaveDisplayValue(/^Monthly Gold/),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Renew' }));

    expect(await screen.findByText(/^Renewed: Monthly Gold from/)).toBeInTheDocument();
    await waitFor(() => expect(names()).not.toContain('Piumi Herath'));
  });

  it('exports the current filters as CSV', async () => {
    const requests: URLSearchParams[] = [];
    server.use(
      http.get(apiUrl('/memberships/expiring.csv'), ({ request }) => {
        requests.push(new URL(request.url).searchParams);
        return undefined;
      }),
    );
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:expiring');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });

    const { user } = await renderList(`${ROUTE}?days=14&branchId=${ATLAS_COLOMBO_BRANCH_ID}`);
    await user.click(screen.getByRole('button', { name: 'Export CSV' }));

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
    expect(Object.fromEntries(requests[0]!)).toEqual({
      days: '14',
      branchId: ATLAS_COLOMBO_BRANCH_ID,
    });
  });

  it('gives finance the list without the Renew action', async () => {
    const { user } = await renderList(ROUTE, 'FINANCE');
    await user.click(screen.getByRole('button', { name: 'Actions for Piumi Herath' }));
    expect(screen.getByRole('menuitem', { name: 'Open profile' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Renew' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Sell membership' })).not.toBeInTheDocument();
  });

  it('shows the header actions by role', async () => {
    await renderList(ROUTE, 'OWNER');
    expect(screen.getByRole('link', { name: 'Membership plans' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sell membership' })).toBeInTheDocument();
  });

  it('hides plans from reception', async () => {
    await renderList(ROUTE, 'RECEPTIONIST');
    expect(screen.queryByRole('link', { name: 'Membership plans' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sell membership' })).toBeInTheDocument();
  });

  it('shows an error state with retry', async () => {
    server.use(
      http.get(apiUrl('/memberships/expiring'), () =>
        HttpResponse.json({ status: 500, code: 'BOOM', detail: 'Server error' }, { status: 500 }),
      ),
    );
    renderApp({ route: ROUTE, user: signInAs('OWNER') });
    expect(await screen.findByText('Server error')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });
});
