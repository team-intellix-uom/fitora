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
import type { CreateServiceInvoiceRequest, InvoiceSummary } from '../types';

allowSlowRenders();

const ROUTE = '/app/billing/invoices';

/** Records the query of every GET /invoices, then lets the billing mock answer. */
function spyOnInvoiceList() {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get(apiUrl('/invoices'), ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return undefined;
    }),
  );
  return {
    last: () => Object.fromEntries(queries.at(-1) ?? []),
    count: () => queries.length,
  };
}

async function renderList(
  route = ROUTE,
  { waitForRows = true, role = 'FINANCE' }: { waitForRows?: boolean; role?: Role } = {},
) {
  const spy = spyOnInvoiceList();
  const result = renderApp({ route, user: signInAs(role) });
  if (waitForRows) await screen.findAllByRole('link', { name: /^INV-/ });
  return { ...result, spy };
}

const filters = () => within(screen.getByRole('region', { name: 'Filters' }));

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('InvoicesPage filters update the query', () => {
  it('loads the first page of every branch by default', async () => {
    const { spy } = await renderList();
    expect(spy.last()).toEqual({ page: '0', size: '20' });
    expect(screen.getAllByRole('row').length).toBeGreaterThan(1);
  });

  it('sends status, source and branch', async () => {
    const { user, spy } = await renderList();

    await user.selectOptions(filters().getByLabelText('Status'), 'PAID');
    await waitFor(() => expect(spy.last()).toMatchObject({ status: 'PAID' }));

    await user.selectOptions(filters().getByLabelText('Source'), 'MEMBERSHIP');
    await waitFor(() => expect(spy.last()).toMatchObject({ status: 'PAID', source: 'MEMBERSHIP' }));

    await user.selectOptions(filters().getByLabelText('Branch'), ATLAS_NUGEGODA_BRANCH_ID);
    await waitFor(() => expect(spy.last()).toMatchObject({ branchId: ATLAS_NUGEGODA_BRANCH_ID }));

    // Every row shown matches.
    await waitFor(() => {
      const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
      expect(rows.length).toBeGreaterThan(0);
      rows.forEach((row) => expect(row).toHaveTextContent('Paid'));
    });
  });

  it('sends the date range', async () => {
    const { spy } = await renderList();
    fireEvent.change(filters().getByLabelText('Issued from'), { target: { value: '2026-01-01' } });
    fireEvent.change(filters().getByLabelText('Issued to'), { target: { value: '2026-12-31' } });
    await waitFor(() => expect(spy.last()).toMatchObject({ from: '2026-01-01', to: '2026-12-31' }));
  });

  it('sends the search once typing pauses', async () => {
    const { user, spy } = await renderList();
    await user.type(filters().getByLabelText('Search'), 'Piumi');
    await waitFor(() => expect(spy.last()).toMatchObject({ search: 'Piumi' }));
    expect(spy.last().search).toBe('Piumi');
  });

  it('sends the member picked, not their name', async () => {
    // FINANCE cannot search members yet (docs/contracts.md, Requests).
    const { user, spy } = await renderList(ROUTE, { role: 'OWNER' });
    await user.type(filters().getByLabelText('Member'), 'Sanduni');
    fireEvent.mouseDown(await screen.findByRole('option', { name: /Sanduni Ekanayake/ }));

    await waitFor(() => expect(spy.last()).toMatchObject({ memberId: MOCK_MEMBERS.sanduni }));
    expect(spy.last()).not.toHaveProperty('memberName');
    expect(filters().getByLabelText('Member')).toHaveValue('Sanduni Ekanayake · MEM-000033');
  });

  it('tells FINANCE it has no access to member search', async () => {
    const { user } = await renderList();
    await user.type(filters().getByLabelText('Member'), 'Sanduni');
    expect(await screen.findByText("You don't have access to member search")).toBeInTheDocument();
  });

  it('restores filters from the URL and clears them', async () => {
    const { user, spy } = await renderList(`${ROUTE}?status=ISSUED&source=PT`);
    expect(spy.last()).toMatchObject({ status: 'ISSUED', source: 'PT' });

    await user.click(filters().getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(spy.last()).toEqual({ page: '0', size: '20' }));
  });

  it('shows the filtered empty state', async () => {
    const { user } = await renderList(`${ROUTE}?from=1999-01-01&to=1999-12-31`, {
      waitForRows: false,
    });
    expect(await screen.findByText('No invoices match these filters')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[1] as HTMLElement);
    expect((await screen.findAllByRole('link', { name: /^INV-/ })).length).toBeGreaterThan(0);
  });

  it('shows an error state with retry', async () => {
    server.use(
      http.get(apiUrl('/invoices'), () =>
        Response.json({ title: 'Server error', status: 500, detail: 'Boom' }, { status: 500 }),
      ),
    );
    renderApp({ route: ROUTE, user: 'FINANCE' });
    expect(await screen.findByText(/Could not load invoices\. Boom/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('InvoicesPage paging and navigation', () => {
  async function addServiceInvoices(count: number) {
    const body: CreateServiceInvoiceRequest = {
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
    };
    for (let i = 0; i < count; i++) await apiClient.post('/invoices', body);
  }

  it('pages, and a filter change goes back to page 0', async () => {
    await addServiceInvoices(15);
    const { user, spy } = await renderList();
    expect(screen.getByText(/Showing 1–20 of/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(spy.last()).toMatchObject({ page: '1' }));
    expect(await screen.findByText(/Showing 21–/)).toBeInTheDocument();

    await user.selectOptions(filters().getByLabelText('Source'), 'SERVICE');
    await waitFor(() => expect(spy.last()).toMatchObject({ page: '0', source: 'SERVICE' }));
  });

  it('opens the invoice detail on row click', async () => {
    const { data } = await apiClient.get<PageResponse<InvoiceSummary>>('/invoices');
    const first = data.content[0] as InvoiceSummary;
    const { user, router } = await renderList();

    const row = screen.getByRole('link', { name: first.number }).closest('tr') as HTMLElement;
    // Click a plain cell (not the link) to exercise the row handler.
    await user.click(within(row).getByText(first.branchName));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/app/billing/invoices/${first.id}`),
    );
  });
});
