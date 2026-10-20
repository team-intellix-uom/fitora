import { screen, waitFor, within } from '@testing-library/react';

import { renderApp } from '@/test/render';

import { signInAs } from '../testUtils';

// Lazy route: load the page module once so a cold import can't eat the 1 s
// findBy* timeout of the first test.
beforeAll(async () => {
  await Promise.all([import('./TenantsPage'), import('./TenantDetailPage')]);
}, 30_000);

const PAGE_READY_TIMEOUT_MS = 5_000;

async function renderTenants(route = '/platform/tenants') {
  const ui = renderApp({ route, user: signInAs('SUPER_ADMIN') });
  await screen.findByRole('table', { name: 'Gyms' }, { timeout: PAGE_READY_TIMEOUT_MS });
  return ui;
}

const table = () => screen.getByRole('table', { name: 'Gyms' });
const bodyRows = () => within(table()).getAllByRole('row').slice(1);
const filters = () => within(screen.getByRole('search', { name: 'Filter gyms' }));

describe('TenantsPage', () => {
  it('lists gyms with slug, owner, plan, branches, status and created date', async () => {
    await renderTenants();

    expect(bodyRows()).toHaveLength(10);
    expect(screen.getByText('1–10 of 12')).toBeInTheDocument();
    // Newest first: Pulse Studio (registered Oct 2026) leads the first page.
    const pulse = await findRow('Pulse Studio');
    expect(pulse).toHaveTextContent('pulse-studio');
    expect(pulse).toHaveTextContent('owner@pulsestudio.lk');
    expect(pulse).toHaveTextContent('Basic');
    expect(within(pulse).getByText('Trial')).toBeInTheDocument();
    expect(pulse).toHaveTextContent('10 Oct 2026');
  });

  it('filters by status and keeps the filter in the URL', async () => {
    const { user, router } = await renderTenants();

    await user.selectOptions(filters().getByRole('combobox', { name: 'Status' }), 'SUSPENDED');

    await waitFor(() =>
      expect(bodyRows().every((r) => within(r).queryByText('Suspended'))).toBe(true),
    );
    expect(bodyRows().length).toBeGreaterThan(0);
    expect(router.state.location.search).toContain('status=SUSPENDED');
  });

  it('shows an empty state when nothing matches', async () => {
    const { user } = await renderTenants();

    await user.type(filters().getByRole('searchbox'), 'no-such-gym');

    expect(await screen.findByText('No gyms match these filters')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('table', { name: 'Gyms' })).toBeInTheDocument();
  });

  it('registers a gym and opens its detail page', async () => {
    const { user, router } = await renderTenants();

    await user.click(screen.getByRole('button', { name: 'Register gym' }));
    const dialog = await screen.findByRole('dialog', { name: 'Register gym' });
    const form = within(dialog);

    // Missing fields are caught before anything is sent.
    await user.click(form.getByRole('button', { name: 'Register gym' }));
    expect((await form.findAllByRole('alert')).length).toBeGreaterThan(0);

    await user.type(form.getByLabelText(/Gym name/), 'Iron Forge');
    expect(form.getByLabelText(/Slug/)).toHaveValue('iron-forge');
    await user.type(form.getByLabelText(/Contact phone/), '+94771234567');
    await user.type(form.getByLabelText(/^Address/), '12 Galle Road, Colombo 03');
    await user.type(form.getByLabelText(/Full name/), 'Sunil Silva');
    await user.type(form.getByLabelText(/^Email/), 'sunil@ironforge.lk');
    await user.type(form.getByLabelText(/^Phone/), '+94771234568');
    await user.click(form.getByRole('radio', { name: /Premium/ }));
    await user.click(form.getByRole('button', { name: 'Register gym' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Iron Forge' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toMatch(/^\/platform\/tenants\/[\w-]+$/);
    expect(screen.getByText(/Premium plan/)).toBeInTheDocument();
  });

  it('shows a slug clash next to the slug field', async () => {
    const { user } = await renderTenants();

    await user.click(screen.getByRole('button', { name: 'Register gym' }));
    const form = within(await screen.findByRole('dialog', { name: 'Register gym' }));
    await user.type(form.getByLabelText(/Gym name/), 'Atlas Fitness');
    await user.type(form.getByLabelText(/Contact phone/), '+94771234567');
    await user.type(form.getByLabelText(/^Address/), '12 Galle Road, Colombo 03');
    await user.type(form.getByLabelText(/Full name/), 'Someone Else');
    await user.type(form.getByLabelText(/^Email/), 'someone@else.lk');
    await user.type(form.getByLabelText(/^Phone/), '+94771234568');
    await user.click(form.getByRole('button', { name: 'Register gym' }));

    expect(await form.findByText('This slug is already used by another gym')).toBeInTheDocument();
    expect(form.getByLabelText(/Slug/)).toHaveAttribute('aria-invalid', 'true');
  });
});

async function findRow(name: string) {
  const link = await within(table()).findByRole('link', { name });
  return link.closest('tr')!;
}
