import { screen, waitFor, within } from '@testing-library/react';

import { apiClient } from '@/lib/api/client';
import type { PageResponse } from '@/lib/api/types';
import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { formatLKR, formatNumber } from '@/lib/utils/format';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { renderApp } from '@/test/render';

import { MOCK_MEMBERS } from '../mocks';
import { signInAs } from '../testUtils';
import type { InvoiceSummary, MemberBalance } from '../types';

function renderTab(memberId: string, role: Role = 'OWNER') {
  return renderApp({ route: `/app/members/${memberId}?tab=billing`, user: signInAs(role) });
}

const panel = () => screen.getByRole('tabpanel');
/** The Billing tab's panel, once the lazy profile page and tab have loaded. */
const findPanel = async () => within(await screen.findByRole('tabpanel'));

function stat(label: string) {
  return within(screen.getByLabelText('Balance')).getByText(label).nextElementSibling?.textContent;
}

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('Member profile Billing tab', () => {
  it("renders the member's balance and invoices", async () => {
    const memberId = MOCK_MEMBERS.piumi;
    const [{ data: balance }, { data: invoices }] = await Promise.all([
      apiClient.get<MemberBalance>(`/members/${memberId}/balance`),
      apiClient.get<PageResponse<InvoiceSummary>>(`/members/${memberId}/invoices`),
    ]);
    renderTab(memberId);

    expect(await screen.findByRole('tab', { name: 'Billing', selected: true })).toBeInTheDocument();
    await within(panel()).findByLabelText('Balance');
    expect(stat('Outstanding')).toBe(formatLKR(balance.outstanding));
    expect(stat('Overdue')).toBe(formatLKR(balance.overdueAmount));
    expect(stat('Open invoices')).toBe(formatNumber(balance.openInvoiceCount));

    const table = within(await within(panel()).findByRole('table', { name: 'Member invoices' }));
    await waitFor(() =>
      expect(table.getAllByRole('link', { name: /^INV-/ })).toHaveLength(invoices.content.length),
    );
    for (const invoice of invoices.content)
      expect(table.getByRole('link', { name: invoice.number })).toHaveAttribute(
        'href',
        `/app/billing/invoices/${invoice.id}`,
      );
  });

  it('records a payment for the member and refreshes the balance', async () => {
    const { user } = renderTab(MOCK_MEMBERS.piumi);
    await (await findPanel()).findByLabelText('Balance');
    const before = stat('Outstanding');

    await user.click(within(panel()).getByRole('button', { name: 'Record payment' }));
    const dialog = within(await screen.findByRole('dialog'));
    const amount = await dialog.findByLabelText(/^Amount/);
    await user.clear(amount);
    await user.type(amount, '1000');
    await user.click(dialog.getByRole('button', { name: 'Record payment' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(stat('Outstanding')).not.toBe(before));
  });

  it('disables Record payment when nothing is owed', async () => {
    // Isuru's seeded invoices are both paid.
    renderTab(MOCK_MEMBERS.isuru);
    await (await findPanel()).findByLabelText('Balance');
    expect(stat('Outstanding')).toBe(formatLKR(0));
    expect(within(panel()).getByRole('button', { name: 'Record payment' })).toBeDisabled();
  });

  it('links New invoice to the form with the member pre-selected', async () => {
    const { user, router } = renderTab(MOCK_MEMBERS.sanduni);
    const link = await (await findPanel()).findByRole('link', { name: 'New invoice' });
    expect(link).toHaveAttribute(
      'href',
      `/app/billing/invoices/new?memberId=${MOCK_MEMBERS.sanduni}`,
    );

    await user.click(link);
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/billing/invoices/new'));
    // By role: the profile page's "Member profile sections" tabs can still be on screen here.
    const member = await screen.findByRole('textbox', { name: /^Member/ });
    expect(member).toHaveValue('Sanduni Ekanayake · MEM-000033');
  });

  it('is not shown to RECEPTIONIST yet', async () => {
    renderApp({ route: `/app/members/${MOCK_MEMBERS.piumi}`, user: signInAs('RECEPTIONIST') });
    await screen.findByRole('tablist');
    expect(screen.queryByRole('tab', { name: 'Billing' })).not.toBeInTheDocument();
  });
});
