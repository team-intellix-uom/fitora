import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID, ATLAS_NUGEGODA_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { MOCK_TRAINERS } from '../mocks';
import { signInAs } from '../testUtils';

const ROUTE = '/app/trainers';

async function renderList(route = ROUTE, role: Role = 'OWNER') {
  const result = renderApp({ route, user: signInAs(role) });
  await screen.findByRole('link', { name: 'Kasun Jayasuriya' });
  return result;
}

const list = () => within(screen.getByRole('region', { name: 'Trainer list' }));
const table = () => within(screen.getByRole('table', { name: 'Trainers' }));
const names = () =>
  table()
    .queryAllByRole('link')
    .map((a) => a.textContent);
const rowOf = (name: string) => {
  const row = table().getByRole('link', { name }).closest('tr');
  if (!row) throw new Error(`no row for ${name}`);
  return within(row);
};

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('Trainers list', () => {
  it('lists every trainer by name with branches and status', async () => {
    await renderList();
    expect(names()).toEqual([
      'Chamari Atapattu',
      'Kasun Jayasuriya',
      'Ruwan Fernando',
      'Tharushi Silva',
    ]);
    expect(rowOf('Kasun Jayasuriya').getByText('Colombo, Nugegoda')).toBeInTheDocument();
    expect(rowOf('Ruwan Fernando').getByText('On leave')).toBeInTheDocument();
    expect(rowOf('Chamari Atapattu').getByText('Inactive')).toBeInTheDocument();
    expect(screen.getByText('4 trainers')).toBeInTheDocument();
    expect(rowOf('Kasun Jayasuriya').getByRole('link')).toHaveAttribute(
      'href',
      `/app/trainers/${MOCK_TRAINERS.kasun}`,
    );
  });

  it('filters by branch and status, keeping them in the URL', async () => {
    const { user, router } = await renderList();
    await user.selectOptions(list().getByLabelText('Branch'), ATLAS_NUGEGODA_BRANCH_ID);
    await waitFor(() =>
      expect(names()).toEqual(['Chamari Atapattu', 'Kasun Jayasuriya', 'Tharushi Silva']),
    );
    await user.selectOptions(list().getByLabelText('Status'), 'inactive');
    await waitFor(() => expect(names()).toEqual(['Chamari Atapattu']));
    expect(router.state.location.search).toBe(
      `?branchId=${ATLAS_NUGEGODA_BRANCH_ID}&status=inactive`,
    );
  });

  it('searches by specialisation and shows an empty state with a way back', async () => {
    const { user } = await renderList();
    await user.type(screen.getByRole('searchbox', { name: 'Search trainers' }), 'strength');
    await waitFor(() => expect(names()).toEqual(['Kasun Jayasuriya']));

    await user.clear(screen.getByRole('searchbox', { name: 'Search trainers' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search trainers' }), 'zumba');
    expect(await screen.findByText('No trainers match')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    await waitFor(() => expect(names()).toHaveLength(4));
  });

  it('reads filters from the URL', async () => {
    renderApp({ route: `${ROUTE}?status=inactive`, user: signInAs('OWNER') });
    await screen.findByRole('link', { name: 'Chamari Atapattu' });
    expect(names()).toEqual(['Chamari Atapattu']);
  });

  it('shows an error with a retry', async () => {
    server.use(
      http.get(apiUrl('/trainers'), () =>
        HttpResponse.json({ status: 500, detail: 'Trainers are unavailable' }, { status: 500 }),
      ),
    );
    renderApp({ route: ROUTE, user: signInAs('OWNER') });
    expect(await screen.findByText('Trainers are unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('is open to reception', async () => {
    await renderList(ROUTE, 'RECEPTIONIST');
    expect(names()).toHaveLength(4);
  });

  it.each<Role>(['OWNER', 'RECEPTIONIST'])('links %s to PT sessions and packages', async (role) => {
    await renderList(ROUTE, role);
    expect(screen.getByRole('link', { name: 'PT sessions' })).toHaveAttribute(
      'href',
      '/app/trainers/sessions',
    );
    expect(screen.getByRole('link', { name: 'PT packages' })).toHaveAttribute(
      'href',
      '/app/trainers/packages',
    );
  });

  it('turns trainers away', async () => {
    renderApp({ route: ROUTE, user: signInAs('TRAINER') });
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });
});

describe('Add trainer', () => {
  const drawer = () => within(screen.getByRole('dialog', { name: 'Add trainer' }));

  it('lets the owner add a staff user as a trainer and opens the new profile', async () => {
    const { user } = await renderList();
    await user.click(screen.getByRole('button', { name: 'Add trainer' }));
    const select = await drawer().findByRole('combobox', { name: /Staff user/ });
    await waitFor(() => expect(select).toBeEnabled());
    await user.selectOptions(select, 'Amaya Gunasekara · amaya@atlasfitness.lk');
    // The selected branch (Colombo) is ticked already.
    expect(drawer().getByRole('checkbox', { name: /Colombo/ })).toBeChecked();
    await user.click(drawer().getByRole('button', { name: 'Add specialisation' }));
    await user.type(drawer().getByLabelText('Specialisation 1'), 'Pilates');
    await user.click(drawer().getByRole('button', { name: 'Add trainer' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Amaya Gunasekara' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Pilates')).toBeInTheDocument();
  });

  it('asks for a staff user and a branch', async () => {
    const { user } = await renderList();
    await user.click(screen.getByRole('button', { name: 'Add trainer' }));
    await waitFor(() =>
      expect(drawer().getByRole('combobox', { name: /Staff user/ })).toBeEnabled(),
    );
    await user.click(drawer().getByRole('checkbox', { name: /Colombo/ }));
    await user.click(drawer().getByRole('button', { name: 'Add trainer' }));
    expect(await drawer().findByText('Choose the staff user to add')).toBeInTheDocument();
    expect(drawer().getByText('Choose at least one branch')).toBeInTheDocument();
  });

  it('is not offered to reception', async () => {
    await renderList(ROUTE, 'RECEPTIONIST');
    expect(screen.queryByRole('button', { name: 'Add trainer' })).not.toBeInTheDocument();
  });
});
