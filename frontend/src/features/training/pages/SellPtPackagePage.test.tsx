import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { formatDate } from '@/lib/utils/date';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { addDays, todayBusinessDate } from '../lib/time';
import { MOCK_MEMBERS, MOCK_PT_PACKAGES } from '../mocks';
import { signInAs } from '../testUtils';

const ROUTE = '/app/trainers/packages/sell';

/** Counts POST /member-pt-packages, then lets the mock answer. */
function spyOnSales() {
  let count = 0;
  server.use(
    http.post(apiUrl('/member-pt-packages'), () => {
      count += 1;
      return undefined;
    }),
  );
  return { count: () => count };
}

async function renderSell(route = ROUTE, role: Role = 'OWNER') {
  const result = renderApp({ route, user: signInAs(role) });
  await screen.findByRole('heading', { name: 'Sell PT package', level: 1 });
  return result;
}

const choice = (name: RegExp) => screen.findByRole('radio', { name });
const summary = () => within(screen.getByRole('region', { name: 'Summary' }));
const confirmButton = () => screen.getByRole('button', { name: 'Confirm sale' });

async function chooseMember(user: ReturnType<typeof renderApp>['user'], name: string) {
  await user.type(screen.getByRole('combobox', { name: /Member/ }), name);
  await user.click(await screen.findByRole('option', { name: new RegExp(name) }));
}

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('SellPtPackagePage', () => {
  it('prefills the member and package from the URL and shows the live summary', async () => {
    await renderSell(
      `${ROUTE}?memberId=${MOCK_MEMBERS.nuwan}&packageId=${MOCK_PT_PACKAGES.intensive20}`,
    );
    expect(await screen.findByDisplayValue(/^Nuwan Senanayake · MEM-/)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('radio', { name: /PT Intensive 20/ })).toBeChecked(),
    );

    const today = todayBusinessDate();
    expect(summary().getByText('20 sessions × 45 min')).toBeInTheDocument();
    expect(summary().getByText(formatDate(addDays(today, 89)))).toBeInTheDocument();
    expect(summary().getByText('LKR 42,000.00')).toBeInTheDocument();
    expect(summary().getByText('LKR 1,050.00')).toBeInTheDocument();
    expect(summary().getByText('LKR 43,050.00')).toBeInTheDocument();
  });

  it('offers only active packages', async () => {
    await renderSell();
    expect(await choice(/PT Starter 5/)).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Summer Shred/ })).not.toBeInTheDocument();
  });

  it('asks for a member and package and blocks a past start, sending nothing', async () => {
    const sales = spyOnSales();
    const { user } = await renderSell();
    await choice(/PT Starter 5/);
    fireEvent.change(screen.getByLabelText(/^Valid from/), {
      target: { value: addDays(todayBusinessDate(), -1) },
    });
    await user.click(confirmButton());
    expect(await screen.findByText('Choose a member')).toBeInTheDocument();
    expect(screen.getByText('Choose a package')).toBeInTheDocument();
    expect(screen.getByText('The start date cannot be in the past')).toBeInTheDocument();
    expect(sales.count()).toBe(0);
  });

  it("shows the member's running PT packages", async () => {
    const { user } = await renderSell();
    await chooseMember(user, 'Piumi Herath');
    expect(await screen.findByText('This member already has PT')).toBeInTheDocument();
    expect(screen.getByText(/^PT Standard 10: \d+ of 10 sessions left/)).toBeInTheDocument();
  });

  it('sells, then offers payment now or later', async () => {
    // Piumi is known to billing's mock, so the sale gets an invoice.
    const { user, router } = await renderSell(
      `${ROUTE}?memberId=${MOCK_MEMBERS.piumi}&packageId=${MOCK_PT_PACKAGES.starter5}`,
    );
    await screen.findByDisplayValue(/^Piumi Herath · /);
    await waitFor(() => expect(screen.getByRole('radio', { name: /PT Starter 5/ })).toBeChecked());
    await user.click(confirmButton());

    expect(await screen.findByRole('heading', { name: 'PT package sold' })).toBeInTheDocument();
    expect(screen.getByText(/^INV-/, { selector: 'dd' })).toBeInTheDocument();
    // Nothing opens until reception chooses to take payment.
    expect(screen.queryByRole('dialog', { name: 'Record payment' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pay later' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sell another' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Record payment' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Record payment' }));
    // The amount defaults to the new invoice's balance.
    expect(await dialog.findByLabelText(/^Amount/)).toHaveValue(12500);
    await user.click(dialog.getByRole('button', { name: 'Record payment' }));

    expect(await screen.findByText('Payment recorded')).toBeInTheDocument();
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/app/members/${MOCK_MEMBERS.piumi}`),
    );
  });

  it('lets the payment wait', async () => {
    const { user, router } = await renderSell(
      `${ROUTE}?memberId=${MOCK_MEMBERS.piumi}&packageId=${MOCK_PT_PACKAGES.starter5}`,
    );
    await screen.findByDisplayValue(/^Piumi Herath · /);
    await waitFor(() => expect(screen.getByRole('radio', { name: /PT Starter 5/ })).toBeChecked());
    await user.click(confirmButton());
    await screen.findByRole('heading', { name: 'PT package sold' });

    // Opening and closing the dialog keeps the sale card's choices.
    await user.click(screen.getByRole('button', { name: 'Record payment' }));
    await screen.findByRole('dialog', { name: 'Record payment' });
    await user.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(screen.getByRole('button', { name: 'Record payment' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Pay later' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/app/members/${MOCK_MEMBERS.piumi}`),
    );
  });

  it('puts an archived member from the server on the member field', async () => {
    const { user } = await renderSell(
      `${ROUTE}?memberId=${MOCK_MEMBERS.hiruni}&packageId=${MOCK_PT_PACKAGES.starter5}`,
    );
    await screen.findByDisplayValue(/^Hiruni /);
    await waitFor(() => expect(screen.getByRole('radio', { name: /PT Starter 5/ })).toBeChecked());
    await user.click(confirmButton());
    expect(
      await screen.findByText('This member is archived. Restore them before selling.'),
    ).toBeInTheDocument();
  });

  it('puts a package archived meanwhile on the package field', async () => {
    server.use(
      http.post(apiUrl('/member-pt-packages'), () =>
        HttpResponse.json(
          { status: 422, code: 'PACKAGE_ARCHIVED', detail: 'This package is archived' },
          { status: 422 },
        ),
      ),
    );
    const { user } = await renderSell(
      `${ROUTE}?memberId=${MOCK_MEMBERS.nuwan}&packageId=${MOCK_PT_PACKAGES.starter5}`,
    );
    await screen.findByDisplayValue(/^Nuwan Senanayake · /);
    await waitFor(() => expect(screen.getByRole('radio', { name: /PT Starter 5/ })).toBeChecked());
    await user.click(confirmButton());
    expect(
      await screen.findByText('This package has just been archived. Choose another.'),
    ).toBeInTheDocument();
  });

  it('is open to reception', async () => {
    await renderSell(ROUTE, 'RECEPTIONIST');
    expect(await choice(/PT Starter 5/)).toBeInTheDocument();
  });

  it.each<Role>(['FINANCE', 'TRAINER'])('turns %s away', async (role) => {
    renderApp({ route: ROUTE, user: signInAs(role) });
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });
});
