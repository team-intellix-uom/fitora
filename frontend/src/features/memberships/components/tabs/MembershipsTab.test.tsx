import { screen, waitFor, within } from '@testing-library/react';

import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { renderApp } from '@/test/render';

import { MOCK_MEMBERS } from '../../mocks';
import { registerMembershipsTab } from '../../profileTab';
import { signInAs } from '../../testUtils';

const READY = { timeout: 5_000 };
/** A Colombo member of the members mocks with no memberships at all. */
const NO_MEMBERSHIPS = '33333333-0000-0000-0001-000000000012';

// The tab is not registered by the feature index yet (docs/contracts.md); register it here.
let unregister: () => void;

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
  unregister = registerMembershipsTab();
});

afterEach(() => unregister());

async function renderTab(memberId: string, role: Role = 'OWNER') {
  const result = renderApp({
    route: `/app/members/${memberId}?tab=memberships`,
    user: signInAs(role),
  });
  await screen.findByRole('heading', { name: 'Current membership' }, READY);
  return result;
}

const card = (plan: string) => within(screen.getByRole('region', { name: plan }));

describe('MembershipsTab', () => {
  it('shows the current membership, history and transactions', async () => {
    await renderTab(MOCK_MEMBERS.dinesh);
    const annual = await screen.findByRole('region', { name: 'Annual Platinum' });
    expect(within(annual).getByText('Active')).toBeInTheDocument();
    expect(within(annual).getByText('10 of 60')).toBeInTheDocument();

    const history = await screen.findByRole('list', { name: 'Membership history' });
    const items = within(history).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Frozen');
    expect(items[1]).toHaveTextContent('Sold');

    const table = await screen.findByRole('table', { name: 'Membership transactions' });
    expect(within(table).getByText('LKR 127,440.00')).toBeInTheDocument();
  });

  it('renews and shows the renewal', async () => {
    const { user } = await renderTab(MOCK_MEMBERS.piumi);
    await screen.findByRole('region', { name: 'Monthly Gold' });
    await user.click(card('Monthly Gold').getByRole('button', { name: 'Renew' }));

    const dialog = await screen.findByRole('dialog', { name: "Renew Piumi Herath's membership" });
    await waitFor(() =>
      expect(within(dialog).getByLabelText(/^Plan/)).toHaveDisplayValue(/^Monthly Gold/),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Renew' }));

    const current = screen.getByRole('region', { name: 'Current membership' });
    expect(await within(current).findByText(/^Renewed: Monthly Gold from/)).toBeInTheDocument();
    await waitFor(() =>
      expect(card('Monthly Gold').queryByRole('button', { name: 'Renew' })).not.toBeInTheDocument(),
    );
  });

  it('ends a freeze after confirmation', async () => {
    const { user } = await renderTab(MOCK_MEMBERS.chathura);
    const offPeak = await screen.findByRole('region', { name: 'Off-Peak Monthly' });
    expect(within(offPeak).getByText('Frozen')).toBeInTheDocument();

    await user.click(within(offPeak).getByRole('button', { name: 'Unfreeze' }));
    const confirm = screen.getByRole('alertdialog', { name: 'End the freeze now?' });
    await user.click(within(confirm).getByRole('button', { name: 'End freeze' }));

    await waitFor(() => expect(card('Off-Peak Monthly').getByText('Active')).toBeInTheDocument());
  });

  it('cancels with a reason and a confirmation (owner)', async () => {
    const { user } = await renderTab(MOCK_MEMBERS.sanduni);
    await screen.findByRole('region', { name: 'Monthly Gold' });
    await user.click(card('Monthly Gold').getByRole('button', { name: 'Cancel membership' }));

    const dialog = screen.getByRole('dialog', { name: 'Cancel membership' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel membership' }));
    expect(await within(dialog).findByText('Enter a reason')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/^Reason/), 'Moving abroad');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel membership' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: "Cancel Sanduni Ekanayake's Monthly Gold?",
    });
    await user.click(within(confirm).getByRole('button', { name: 'Yes, cancel it' }));

    expect(await screen.findByText('Monthly Gold cancelled')).toBeInTheDocument();
    await waitFor(() => expect(card('Monthly Gold').getByText('Cancelled')).toBeInTheDocument());
  });

  it('gives reception renew and freeze but not cancel', async () => {
    await renderTab(MOCK_MEMBERS.sanduni, 'RECEPTIONIST');
    const gold = await screen.findByRole('region', { name: 'Monthly Gold' });
    expect(within(gold).getByRole('button', { name: 'Renew' })).toBeInTheDocument();
    expect(within(gold).getByRole('button', { name: 'Freeze' })).toBeInTheDocument();
    expect(
      within(gold).queryByRole('button', { name: 'Cancel membership' }),
    ).not.toBeInTheDocument();
  });

  it('offers a sale to a member without memberships', async () => {
    await renderTab(NO_MEMBERSHIPS);
    expect(await screen.findByText('No membership yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sell membership' })).toHaveAttribute(
      'href',
      `/app/memberships/sell?memberId=${NO_MEMBERSHIPS}`,
    );
  });

  it('is not shown to trainers', async () => {
    renderApp({ route: `/app/members/${MOCK_MEMBERS.dinesh}`, user: signInAs('TRAINER') });
    await screen.findByRole('tablist', {}, READY);
    expect(screen.queryByRole('tab', { name: 'Memberships' })).not.toBeInTheDocument();
  });
});
