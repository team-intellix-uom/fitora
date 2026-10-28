import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';

import { apiClient } from '@/lib/api/client';
import type { PageResponse } from '@/lib/api/types';
import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID, ATLAS_NUGEGODA_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { MOCK_MEMBERS } from '../mocks';
import { allowSlowRenders, signInAs } from '../testUtils';
import type { Invoice, Payment } from '../types';

allowSlowRenders();

const ROUTE = '/app/billing/payments';

/** Records the query of every GET /payments, then lets the billing mock answer. */
function spyOnPaymentList() {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get(apiUrl('/payments'), ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return undefined;
    }),
  );
  return { last: () => Object.fromEntries(queries.at(-1) ?? []) };
}

async function renderList(
  route = ROUTE,
  { waitForRows = true, role = 'FINANCE' }: { waitForRows?: boolean; role?: Role } = {},
) {
  const spy = spyOnPaymentList();
  const result = renderApp({ route, user: signInAs(role) });
  if (waitForRows) await screen.findAllByRole('link', { name: /^RCPT-/ });
  return { ...result, spy };
}

const filters = () => within(screen.getByRole('region', { name: 'Filters' }));
const bodyRows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('PaymentsPage filters update the query', () => {
  it('loads the first page of every branch by default', async () => {
    const { spy } = await renderList();
    expect(spy.last()).toEqual({ page: '0', size: '20' });
    expect(screen.getByRole('navigation', { name: 'Billing' })).toBeInTheDocument();
  });

  it('sends method and branch, and every row matches', async () => {
    const { user, spy } = await renderList();

    await user.selectOptions(filters().getByLabelText('Method'), 'CARD');
    await waitFor(() => expect(spy.last()).toMatchObject({ method: 'CARD' }));

    await user.selectOptions(filters().getByLabelText('Branch'), ATLAS_COLOMBO_BRANCH_ID);
    await waitFor(() =>
      expect(spy.last()).toMatchObject({ method: 'CARD', branchId: ATLAS_COLOMBO_BRANCH_ID }),
    );

    await waitFor(() => {
      const rows = bodyRows();
      expect(rows.length).toBeGreaterThan(0);
      rows.forEach((row) => expect(row).toHaveTextContent('Card'));
    });
  });

  it('sends the date range', async () => {
    const { spy } = await renderList();
    fireEvent.change(filters().getByLabelText('Paid from'), { target: { value: '2026-01-01' } });
    fireEvent.change(filters().getByLabelText('Paid to'), { target: { value: '2026-12-31' } });
    await waitFor(() => expect(spy.last()).toMatchObject({ from: '2026-01-01', to: '2026-12-31' }));
  });

  it('sends the search once typing pauses', async () => {
    const { user, spy } = await renderList();
    await user.type(filters().getByLabelText('Search'), 'AUTH');
    await waitFor(() => expect(spy.last()).toMatchObject({ search: 'AUTH' }));
  });

  it('sends the member picked, not their name', async () => {
    const { user, spy } = await renderList(ROUTE, { role: 'OWNER' });
    await user.type(filters().getByLabelText('Member'), 'Piumi');
    fireEvent.mouseDown(await screen.findByRole('option', { name: /Piumi Herath/ }));

    await waitFor(() => expect(spy.last()).toMatchObject({ memberId: MOCK_MEMBERS.piumi }));
    expect(spy.last()).not.toHaveProperty('memberName');
    await waitFor(() => bodyRows().forEach((row) => expect(row).toHaveTextContent('Piumi Herath')));
  });

  it('restores filters from the URL and clears them', async () => {
    const { user, spy } = await renderList(
      `${ROUTE}?method=CASH&branchId=${ATLAS_NUGEGODA_BRANCH_ID}`,
    );
    expect(spy.last()).toMatchObject({ method: 'CASH', branchId: ATLAS_NUGEGODA_BRANCH_ID });

    await user.click(filters().getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(spy.last()).toEqual({ page: '0', size: '20' }));
  });

  it('shows the filtered empty state', async () => {
    await renderList(`${ROUTE}?from=1999-01-01&to=1999-12-31`, { waitForRows: false });
    expect(await screen.findByText('No payments match these filters')).toBeInTheDocument();
  });

  it('shows an error state with retry', async () => {
    server.use(
      http.get(apiUrl('/payments'), () =>
        Response.json({ title: 'Server error', status: 500, detail: 'Boom' }, { status: 500 }),
      ),
    );
    renderApp({ route: ROUTE, user: 'FINANCE' });
    expect(await screen.findByText(/Could not load payments\. Boom/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('PaymentsPage paging and navigation', () => {
  /** One service invoice + one cash payment per call, at the current branch. */
  async function addPayments(count: number) {
    for (let i = 0; i < count; i++) {
      const { data: invoice } = await apiClient.post<Invoice>('/invoices', {
        memberId: MOCK_MEMBERS.piumi,
        issueDate: '2026-01-01',
        dueDate: '2026-01-15',
        lines: [
          {
            description: 'Towel',
            quantity: 1,
            unitPrice: 300,
            discountType: 'AMOUNT',
            discountValue: 0,
            taxRate: 0,
          },
        ],
      });
      await apiClient.post(
        '/payments',
        {
          memberId: MOCK_MEMBERS.piumi,
          method: 'CASH',
          amount: 300,
          allocations: [{ invoiceId: invoice.id, amount: 300 }],
        },
        { headers: { 'Idempotency-Key': crypto.randomUUID() } },
      );
    }
  }

  it('pages, and a filter change goes back to page 0', async () => {
    await addPayments(15);
    const { user, spy } = await renderList();
    expect(screen.getByText(/Showing 1–20 of/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(spy.last()).toMatchObject({ page: '1' }));
    expect(await screen.findByText(/Showing 21–/)).toBeInTheDocument();

    await user.selectOptions(filters().getByLabelText('Method'), 'CASH');
    await waitFor(() => expect(spy.last()).toMatchObject({ page: '0', method: 'CASH' }));
  });

  it('opens the receipt on row click', async () => {
    const { data } = await apiClient.get<PageResponse<Payment>>('/payments');
    const first = data.content[0] as Payment;
    const { user, router } = await renderList();

    const row = screen.getByRole('link', { name: first.number }).closest('tr') as HTMLElement;
    await user.click(within(row).getByText(first.branchName));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/app/billing/payments/${first.id}`),
    );
  });
});
