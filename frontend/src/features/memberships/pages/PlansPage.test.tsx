import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { signInAs } from '../testUtils';

const ROUTE = '/app/memberships/plans';

async function renderPlans(route = ROUTE, role: Role = 'OWNER') {
  const result = renderApp({ route, user: signInAs(role) });
  await screen.findByRole('article', { name: 'Monthly Gold' });
  return result;
}

const card = (name: string) => screen.getByRole('article', { name });

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('PlansPage', () => {
  it('shows active plans grouped by category', async () => {
    await renderPlans();
    expect(screen.getByRole('heading', { level: 2, name: 'Gym + classes' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Gym only' })).toBeInTheDocument();
    const combo = screen.getByRole('region', { name: 'Gym + classes' });
    expect(within(combo).getAllByRole('article')).toHaveLength(2);
    expect(screen.queryByRole('article', { name: 'Summer Shred 6 Weeks' })).not.toBeInTheDocument();

    const student = card('Student Monthly');
    expect(within(student).getByText(/Mon–Fri 06:00–16:00/)).toBeInTheDocument();
    expect(within(card('Monthly Gold')).getByText('Up to 14 days per term')).toBeInTheDocument();
  });

  it('searches by name', async () => {
    const { user } = await renderPlans();
    await user.type(screen.getByRole('searchbox', { name: 'Search plans' }), 'silver');
    await waitFor(() =>
      expect(screen.queryByRole('article', { name: 'Monthly Gold' })).not.toBeInTheDocument(),
    );
    expect(card('Quarterly Silver')).toBeInTheDocument();
  });

  it('shows archived plans through the status filter and restores one', async () => {
    const { user } = await renderPlans();
    await user.click(screen.getByRole('button', { name: /Filters/ }));
    const drawer = screen.getByRole('dialog', { name: 'Filter plans' });
    await user.selectOptions(within(drawer).getByLabelText('Status'), 'ARCHIVED');
    await user.click(within(drawer).getByRole('button', { name: 'Apply filters' }));

    const archived = await screen.findByRole('article', { name: 'Summer Shred 6 Weeks' });
    await user.click(
      within(archived).getByRole('button', { name: 'Restore Summer Shred 6 Weeks' }),
    );
    const confirm = screen.getByRole('alertdialog', { name: 'Restore Summer Shred 6 Weeks?' });
    await user.click(within(confirm).getByRole('button', { name: 'Restore plan' }));

    expect(await screen.findByText('Summer Shred 6 Weeks restored')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('article', { name: 'Summer Shred 6 Weeks' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('archives a plan only after confirmation', async () => {
    const { user } = await renderPlans();
    await user.click(within(card('Day Pass')).getByRole('button', { name: 'Archive Day Pass' }));
    const confirm = screen.getByRole('alertdialog', { name: 'Archive Day Pass?' });
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(card('Day Pass')).toBeInTheDocument();

    await user.click(within(card('Day Pass')).getByRole('button', { name: 'Archive Day Pass' }));
    await user.click(screen.getByRole('button', { name: 'Archive plan' }));
    expect(await screen.findByText('Day Pass archived')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('article', { name: 'Day Pass' })).not.toBeInTheDocument(),
    );
  });

  it('validates the new-plan form, then creates the plan with access rules', async () => {
    const { user } = await renderPlans();
    await user.click(screen.getByRole('button', { name: 'New plan' }));
    const drawer = screen.getByRole('dialog', { name: 'New plan' });
    const form = within(drawer);

    await user.click(form.getByRole('button', { name: 'Create plan' }));
    expect(await form.findByText('Name is required')).toBeInTheDocument();
    expect(form.getByText('Enter a price of 0 or more')).toBeInTheDocument();

    await user.type(form.getByLabelText(/^Name/), 'Weekday Mornings');
    await user.type(form.getByLabelText(/^Price/), '7000');
    await user.selectOptions(form.getByLabelText(/^Valid at/), 'SELECTED_BRANCHES');
    await user.click(form.getByRole('button', { name: 'Create plan' }));
    expect(await form.findByText('Choose at least one branch')).toBeInTheDocument();

    await user.click(form.getByLabelText(/^Colombo/));
    await user.click(form.getByRole('button', { name: 'Add time window' }));
    const window1 = form.getByRole('group', { name: 'Time window 1' });
    await user.clear(within(window1).getByLabelText('To'));
    await user.type(within(window1).getByLabelText('To'), '05:00');
    await user.click(form.getByRole('button', { name: 'Create plan' }));
    expect(await form.findByText('End must be after start')).toBeInTheDocument();

    await user.clear(within(window1).getByLabelText('To'));
    await user.type(within(window1).getByLabelText('To'), '10:00');
    await user.click(form.getByRole('button', { name: 'Create plan' }));

    expect(await screen.findByText('Weekday Mornings created')).toBeInTheDocument();
    const created = await screen.findByRole('article', { name: 'Weekday Mornings' });
    expect(within(created).getByText(/Mon 06:00–10:00/)).toBeInTheDocument();
  });

  it('shows a taken name on the name field', async () => {
    const { user } = await renderPlans();
    await user.click(screen.getByRole('button', { name: 'New plan' }));
    const form = within(screen.getByRole('dialog', { name: 'New plan' }));
    await user.type(form.getByLabelText(/^Name/), 'day pass');
    await user.type(form.getByLabelText(/^Price/), '1000');
    await user.click(form.getByRole('button', { name: 'Create plan' }));
    expect(await form.findByText('A plan with this name already exists')).toBeInTheDocument();
  });

  it('edits a plan', async () => {
    const { user } = await renderPlans();
    await user.click(within(card('Day Pass')).getByRole('button', { name: 'Edit Day Pass' }));
    const form = within(screen.getByRole('dialog', { name: 'Edit Day Pass' }));
    const price = form.getByLabelText(/^Price/);
    await user.clear(price);
    await user.type(price, '1750');
    await user.click(form.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Day Pass saved')).toBeInTheDocument();
    await waitFor(() =>
      expect(within(card('Day Pass')).getByText(/1,750\.00/)).toBeInTheDocument(),
    );
  });

  it('shows an empty state when nothing matches', async () => {
    renderApp({ route: `${ROUTE}?search=zzz`, user: signInAs('OWNER') });
    expect(await screen.findByText('No plans match')).toBeInTheDocument();
  });

  it('shows an error state with retry', async () => {
    server.use(
      http.get(apiUrl('/membership-plans'), () =>
        HttpResponse.json({ status: 500, code: 'BOOM', detail: 'Server error' }, { status: 500 }),
      ),
    );
    renderApp({ route: ROUTE, user: signInAs('OWNER') });
    expect(await screen.findByText('Plans could not be loaded')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('is for owners only', async () => {
    renderApp({ route: ROUTE, user: signInAs('RECEPTIONIST') });
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });
});
