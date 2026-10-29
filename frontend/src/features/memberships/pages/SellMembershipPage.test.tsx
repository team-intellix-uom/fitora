import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import { apiClient } from '@/lib/api/client';
import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID, ATLAS_NUGEGODA_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { addDays, todayBusinessDate } from '../lib/dates';
import { MOCK_MEMBERS } from '../mocks';
import { signInAs } from '../testUtils';
import type { MemberMemberships } from '../types';

const ROUTE = '/app/memberships/sell';

/** Counts POST /memberships, then lets the mock answer. */
function spyOnSales() {
  let count = 0;
  server.use(
    http.post(apiUrl('/memberships'), () => {
      count += 1;
      return undefined;
    }),
  );
  return { count: () => count };
}

async function renderSell(route = ROUTE, role: Role = 'OWNER') {
  const result = renderApp({ route, user: signInAs(role) });
  await screen.findByRole('heading', { name: 'Sell membership', level: 1 });
  return result;
}

const plan = (name: RegExp | string) => screen.findByRole('radio', { name });
const summary = () => within(screen.getByRole('region', { name: 'Summary' }));
const confirmButton = () => screen.getByRole('button', { name: 'Confirm sale' });

async function chooseMember(user: ReturnType<typeof renderApp>['user'], name: string) {
  await user.type(screen.getByRole('combobox', { name: /Member/ }), name);
  await user.click(await screen.findByRole('option', { name: new RegExp(name) }));
}

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('SellMembershipPage', () => {
  it('prefills ?memberId= and starts after the current membership', async () => {
    signInAs('RECEPTIONIST');
    const { data } = await apiClient.get<MemberMemberships>(
      `/members/${MOCK_MEMBERS.piumi}/memberships`,
    );
    const currentEnd = data.current!.endDate;

    await renderSell(`${ROUTE}?memberId=${MOCK_MEMBERS.piumi}`, 'RECEPTIONIST');
    expect(await screen.findByDisplayValue('Piumi Herath · MEM-000035')).toBeInTheDocument();
    expect(await screen.findByText('This member already has a membership')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByLabelText(/^Start date/)).toHaveValue(addDays(currentEnd, 1)),
    );
  });

  it('lists only the plans sold at the selected branch', async () => {
    await renderSell();
    expect(await plan(/Student Monthly/)).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Off-Peak Monthly/ })).not.toBeInTheDocument();
  });

  it('lists Nugegoda-only plans when Nugegoda is selected', async () => {
    window.localStorage.setItem('fitora.selectedBranchId', ATLAS_NUGEGODA_BRANCH_ID);
    await renderSell();
    expect(await plan(/Off-Peak Monthly/)).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Student Monthly/ })).not.toBeInTheDocument();
  });

  it('blocks a discount above the plan max and sends nothing', async () => {
    const sales = spyOnSales();
    const { user } = await renderSell();
    await chooseMember(user, 'Nuwan Senanayake');
    await user.click(await plan(/Monthly Gold/));
    const discount = screen.getByLabelText(/^Discount/);
    await user.clear(discount);
    await user.type(discount, '11');

    expect(await screen.findByText('The max discount for this plan is 10%')).toBeInTheDocument();
    expect(confirmButton()).toBeDisabled();
    expect(summary().getByText('Fix the discount to see the total')).toBeInTheDocument();
    expect(sales.count()).toBe(0);
  });

  it('blocks a start date in the past', async () => {
    const sales = spyOnSales();
    const { user } = await renderSell();
    await chooseMember(user, 'Nuwan Senanayake');
    await user.click(await plan(/Day Pass/));
    fireEvent.change(screen.getByLabelText(/^Start date/), {
      target: { value: addDays(todayBusinessDate(), -1) },
    });
    expect(await screen.findByText('The start date cannot be in the past')).toBeInTheDocument();

    await user.click(confirmButton());
    expect(sales.count()).toBe(0);
  });

  it('shows the live total with discount and tax', async () => {
    const { user } = await renderSell();
    await user.click(await plan(/Annual Platinum/));
    const discount = screen.getByLabelText(/^Discount/);
    await user.clear(discount);
    await user.type(discount, '10');
    await waitFor(() => expect(summary().getByText('LKR 127,440.00')).toBeInTheDocument());
    expect(summary().getByText('−LKR 12,000.00')).toBeInTheDocument();
    expect(summary().getByText('LKR 19,440.00')).toBeInTheDocument();
  });

  it('sells, then offers payment now or later', async () => {
    // Piumi is known to billing's mock, so the sale gets an invoice.
    const { user, router } = await renderSell(`${ROUTE}?memberId=${MOCK_MEMBERS.piumi}`);
    await screen.findByDisplayValue('Piumi Herath · MEM-000035');
    await user.click(await plan(/Monthly Gold/));
    await user.click(confirmButton());

    expect(await screen.findByRole('heading', { name: 'Membership sold' })).toBeInTheDocument();
    expect(screen.getByText(/^INV-/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Record payment' }));
    expect(await screen.findByRole('dialog', { name: 'Record payment' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close dialog' }));

    await user.click(screen.getByRole('link', { name: 'Pay later' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/app/members/${MOCK_MEMBERS.piumi}`),
    );
    expect(router.state.location.search).toBe('?tab=memberships');
  });

  it('shows an overlap from the server as a banner', async () => {
    server.use(
      http.post(apiUrl('/memberships'), () =>
        HttpResponse.json(
          {
            status: 409,
            code: 'OVERLAPPING_MEMBERSHIP',
            detail: 'This member already has a membership for these dates',
          },
          { status: 409 },
        ),
      ),
    );
    const { user } = await renderSell();
    await chooseMember(user, 'Nuwan Senanayake');
    await user.click(await plan(/Day Pass/));
    await user.click(confirmButton());
    const banner = await screen.findByText('The membership was not sold');
    expect(banner).toBeInTheDocument();
    expect(
      screen.getByText('This member already has a membership for these dates'),
    ).toBeInTheDocument();
  });

  it('puts a server DISCOUNT_ABOVE_MAX on the discount field', async () => {
    server.use(
      http.post(apiUrl('/memberships'), () =>
        HttpResponse.json(
          { status: 422, code: 'DISCOUNT_ABOVE_MAX', detail: 'Max is 5% today' },
          { status: 422 },
        ),
      ),
    );
    const { user } = await renderSell();
    await chooseMember(user, 'Nuwan Senanayake');
    await user.click(await plan(/Monthly Gold/));
    await user.click(confirmButton());
    expect(await screen.findByText('Max is 5% today')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Discount/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('is not for finance', async () => {
    renderApp({ route: ROUTE, user: signInAs('FINANCE') });
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });
});
