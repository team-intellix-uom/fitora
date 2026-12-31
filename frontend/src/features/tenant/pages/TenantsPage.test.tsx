import { screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';

import { apiUrl, problem } from '@/mocks/db';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { signInAs } from '../testUtils';

// Lazy routes: load the page modules once so a cold import can't time out the first test.
beforeAll(async () => {
  await Promise.all([import('./TenantsPage'), import('./TenantDetailPage')]);
}, 30_000);

const table = () => screen.getByRole('table', { name: 'Gyms' });
const bodyRows = () => within(table()).getAllByRole('row').slice(1);
const filters = () => within(screen.getByRole('search', { name: 'Filter gyms' }));

async function renderGyms(route = '/platform/tenants') {
  const ui = renderApp({ route, user: signInAs('SUPER_ADMIN') });
  await within(await screen.findByRole('table', { name: 'Gyms' })).findAllByRole('link');
  return ui;
}

describe('TenantsPage', () => {
  it('lists the newest gyms and turns the page', async () => {
    const { user, router } = await renderGyms();

    expect(bodyRows()).toHaveLength(20);
    expect(bodyRows()[0]).toHaveTextContent('Iron Temple');
    expect(bodyRows()[0]).toHaveTextContent('Gym ID: iron-temple');
    expect(bodyRows()[0]).toHaveTextContent('Trial');

    await user.click(screen.getByRole('button', { name: /next/i }));

    await waitFor(() => expect(bodyRows()).toHaveLength(4));
    expect(router.state.location.search).toBe('?page=1');
    expect(table()).toHaveTextContent('Atlas Fitness');
  });

  it('has one Gyms menu item, next to Overview', async () => {
    await renderGyms();
    const links = within(screen.getByRole('navigation', { name: 'Platform' })).getAllByRole('link');
    const labels = links.map((a) => a.textContent);
    expect(labels.filter((l) => l === 'Gyms')).toHaveLength(1);
    expect(labels.filter((l) => l === 'Overview')).toHaveLength(1);
  });

  it('searches and filters, keeps the filters in the URL, and clears them', async () => {
    const { user, router } = await renderGyms();

    await user.selectOptions(filters().getByRole('combobox', { name: 'Status' }), 'SUSPENDED');
    await waitFor(() => expect(bodyRows()).toHaveLength(3));
    await user.selectOptions(filters().getByRole('combobox', { name: 'Plan' }), 'BASIC');
    await waitFor(() => expect(bodyRows()).toHaveLength(2));
    await user.type(filters().getByRole('searchbox'), 'ridge');
    await waitFor(() => expect(bodyRows()).toHaveLength(1));
    expect(router.state.location.search).toBe('?status=SUSPENDED&plan=BASIC&search=ridge');

    await user.type(filters().getByRole('searchbox'), ' nowhere');
    expect(await screen.findByText('No gyms match these filters')).toBeInTheDocument();

    await user.click(filters().getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    expect(router.state.location.search).toBe('');
    expect(filters().getByRole('searchbox')).toHaveValue('');
  });

  it('opens already filtered from a link and sorts by name', async () => {
    const { user } = await renderGyms('/platform/tenants?status=TRIAL');
    expect(bodyRows()).toHaveLength(4);
    expect(filters().getByRole('combobox', { name: 'Status' })).toHaveValue('TRIAL');

    await user.click(within(table()).getByRole('button', { name: 'Gym' }));
    await waitFor(() => expect(bodyRows()[1]).toHaveTextContent('Lagoon Fit'));
    expect(bodyRows()[3]).toHaveTextContent('Summit Strength');
  });

  it('offers a way back from a page past the end', async () => {
    const { user } = renderApp({
      route: '/platform/tenants?page=9',
      user: signInAs('SUPER_ADMIN'),
    });
    await user.click(await screen.findByRole('button', { name: 'Go to the first page' }));
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
  });

  it('shows an error and retries', async () => {
    server.use(
      http.get(
        apiUrl('/platform/tenants'),
        () => problem({ status: 400, code: 'OOPS', message: 'The list is broken.' }),
        { once: true },
      ),
    );
    const { user } = renderApp({ route: '/platform/tenants', user: signInAs('SUPER_ADMIN') });

    expect(await screen.findByText('The list is broken.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: 'Iron Temple' })).toBeInTheDocument();
  });

  it('registers a gym: checks the form, shows a taken gym ID, then opens the new gym', async () => {
    const { user, router } = await renderGyms();
    await user.click(screen.getByRole('button', { name: 'Register gym' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Register gym' }));
    const submit = () => user.click(dialog.getByRole('button', { name: 'Register gym' }));

    await submit();
    expect(await dialog.findByText('Gym name is required')).toBeInTheDocument();
    expect(dialog.getByText('Email is required')).toBeInTheDocument();

    // The gym ID follows the name until it is edited.
    await user.type(dialog.getByLabelText(/^Gym name/), 'Atlas Fitness');
    expect(dialog.getByLabelText(/^Gym ID/)).toHaveValue('atlas-fitness');
    await user.type(dialog.getByLabelText(/^Gym phone/), '077 123 4567');
    await user.type(dialog.getByLabelText(/^Address/), '12 Galle Road, Colombo');
    await user.type(dialog.getByLabelText(/^Full name/), 'Sunil Silva');
    await user.type(dialog.getByLabelText(/^Owner phone/), '077 123 4568');
    await user.type(dialog.getByLabelText(/^Email/), 'sunil@example.com');
    expect(dialog.getByLabelText(/^Currency/)).toHaveValue('LKR'); // FR-TEN-02 default
    await user.selectOptions(dialog.getByLabelText(/^Currency/), 'USD');
    await submit();
    expect(await dialog.findByText('Another gym already uses this slug.')).toBeInTheDocument();

    await user.clear(dialog.getByLabelText(/^Gym ID/));
    await user.type(dialog.getByLabelText(/^Gym ID/), 'atlas-south');
    await user.type(dialog.getByLabelText(/^Gym name/), ' South');
    expect(dialog.getByLabelText(/^Gym ID/)).toHaveValue('atlas-south');
    await submit();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Atlas Fitness South' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toMatch(/^\/platform\/tenants\/[\w-]+$/);
    expect(screen.getByText('Trial ends')).toBeInTheDocument();
    expect(screen.getByText('USD — US dollar')).toBeInTheDocument();
  });
});
