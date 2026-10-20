import { screen, within } from '@testing-library/react';

import { ATLAS_TENANT_ID, PULSE_TENANT_ID } from '@/mocks/db';
import { renderApp } from '@/test/render';

import { signInAs } from '../testUtils';

beforeAll(async () => {
  await import('./TenantDetailPage');
}, 30_000);

const PAGE_READY_TIMEOUT_MS = 5_000;

async function renderDetail(tenantId: string, name: string) {
  const ui = renderApp({ route: `/platform/tenants/${tenantId}`, user: signInAs('SUPER_ADMIN') });
  await screen.findByRole('heading', { level: 1, name }, { timeout: PAGE_READY_TIMEOUT_MS });
  return ui;
}

describe('TenantDetailPage', () => {
  it('shows overview, subscription and branches', async () => {
    await renderDetail(ATLAS_TENANT_ID, 'Atlas Fitness');

    expect(screen.getByText('Nimal Perera')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Subscription' })).toBeInTheDocument();
    const branches = await screen.findByRole('list', { name: 'Branches' });
    expect(within(branches).getAllByRole('listitem')).toHaveLength(2);
    expect(branches).toHaveTextContent('Colombo');
    expect(branches).toHaveTextContent('Nugegoda');
    // ACTIVE: suspend or cancel, not activate.
    expect(screen.getByRole('button', { name: 'Suspend' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Activate' })).not.toBeInTheDocument();
  });

  it('suspends after a confirmed reason, then activates again', async () => {
    const { user } = await renderDetail(PULSE_TENANT_ID, 'Pulse Studio');

    await user.click(screen.getByRole('button', { name: 'Suspend' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Suspend this gym?' });
    // Focus starts on the safe choice.
    expect(within(confirm).getByRole('button', { name: 'Keep as is' })).toHaveFocus();

    await user.click(within(confirm).getByRole('button', { name: 'Suspend' }));
    expect(await within(confirm).findByText('Give a reason')).toBeInTheDocument();

    await user.type(within(confirm).getByLabelText(/Reason/), 'Unpaid subscription');
    await user.click(within(confirm).getByRole('button', { name: 'Suspend' }));

    expect(await screen.findByText('Unpaid subscription')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getAllByText('Suspended').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Activate' }));
    const activate = await screen.findByRole('alertdialog', { name: 'Activate this gym?' });
    await user.click(within(activate).getByRole('button', { name: 'Activate' }));
    expect(await screen.findByRole('button', { name: 'Suspend' })).toBeInTheDocument();
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0);
  });

  it('shows "Gym not found" for an unknown id', async () => {
    renderApp({
      route: '/platform/tenants/00000000-0000-0000-0000-00000000dead',
      user: signInAs('SUPER_ADMIN'),
    });
    expect(
      await screen.findByText('Gym not found', {}, { timeout: PAGE_READY_TIMEOUT_MS }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to gyms' })).toBeInTheDocument();
  });
});
