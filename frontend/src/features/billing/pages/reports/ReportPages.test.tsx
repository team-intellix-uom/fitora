import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';

import { apiClient } from '@/lib/api/client';
import type { Role } from '@/lib/auth';
import { branchStore } from '@/lib/branch/branchStore';
import { formatLKR, formatNumber, formatPercent } from '@/lib/utils/format';
import { ATLAS_COLOMBO_BRANCH_ID, ATLAS_NUGEGODA_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { PAYMENT_METHOD_LABEL } from '../../components/recordPaymentSchema';
import { AGING_BUCKET_LABEL, AGING_BUCKETS } from '../../labels';
import { startOfMonth, todayBusinessDate } from '../../lib/dates';
import { allowSlowRenders, signInAs, stubResizeObserver } from '../../testUtils';
import type {
  DailyCollectionReport,
  OutstandingReport,
  PaymentMethodReport,
  RevenueReport,
} from '../../types';

allowSlowRenders();
stubResizeObserver();

const BASE = '/app/billing/reports';

/** Records the query of every GET to `path`, then lets the billing mock answer. */
function spyOn(path: string) {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get(apiUrl(path), ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return undefined;
    }),
  );
  return { last: () => Object.fromEntries(queries.at(-1) ?? []), count: () => queries.length };
}

function render(route: string, role: Role = 'FINANCE') {
  return renderApp({ route, user: signInAs(role) });
}

/** The value shown next to a <dt> in a StatList. */
function stat(list: string, label: string) {
  return within(screen.getByLabelText(list)).getByText(label).nextElementSibling?.textContent;
}

/** A body/footer row of a table, found by its row header (the row's name starts with it). */
function row(table: string, header: string) {
  return within(screen.getByRole('table', { name: table })).getByRole('row', {
    name: (name) => name.startsWith(`${header} `),
  });
}

/** jsdom's Blob has no text(); FileReader works. */
function readText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Could not read the blob'));
    reader.readAsText(blob);
  });
}

const filters = () => within(screen.getByRole('region', { name: 'Filters' }));

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('Outstanding balances report', () => {
  it('shows aging totals and member rows that match the mock', async () => {
    const asOf = todayBusinessDate();
    const { data } = await apiClient.get<OutstandingReport>('/billing/reports/outstanding', {
      params: { asOf },
    });
    render(`${BASE}/outstanding`);
    await screen.findByLabelText('Aging summary');

    expect(stat('Aging summary', AGING_BUCKET_LABEL.notYetDue)).toBe(
      formatLKR(data.buckets.notYetDue),
    );
    for (const key of AGING_BUCKETS)
      expect(stat('Aging summary', AGING_BUCKET_LABEL[key])).toBe(formatLKR(data.buckets[key]));
    expect(stat('Aging summary', 'Total outstanding')).toBe(formatLKR(data.buckets.total));
    // Seed has a balance in every aging bucket.
    AGING_BUCKETS.forEach((key) => expect(data.buckets[key]).toBeGreaterThan(0));

    const table = within(screen.getByRole('table', { name: 'Outstanding by member' }));
    expect(table.getAllByRole('row')).toHaveLength(data.rows.content.length + 1);
    const first = data.rows.content[0];
    if (!first) throw new Error('seed has outstanding rows');
    const firstRow = table.getByRole('link', { name: first.member.fullName }).closest('tr');
    expect(firstRow).toHaveTextContent(formatLKR(first.buckets.total));
  });

  it('sends as-of date and branch', async () => {
    const spy = spyOn('/billing/reports/outstanding');
    const { user } = render(`${BASE}/outstanding`);
    await screen.findByLabelText('Aging summary');

    fireEvent.change(filters().getByLabelText('As of'), { target: { value: '2026-01-31' } });
    await waitFor(() => expect(spy.last()).toMatchObject({ asOf: '2026-01-31' }));
    await user.selectOptions(filters().getByLabelText('Branch'), ATLAS_NUGEGODA_BRANCH_ID);
    await waitFor(() =>
      expect(spy.last()).toMatchObject({ asOf: '2026-01-31', branchId: ATLAS_NUGEGODA_BRANCH_ID }),
    );
  });

  it('exports the CSV through the API client', async () => {
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:csv');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const names: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });

    const { user } = render(`${BASE}/outstanding`);
    await user.click(await screen.findByRole('button', { name: 'Export CSV' }));

    await waitFor(() => expect(names).toEqual([`outstanding-${todayBusinessDate()}.csv`]));
    const blob = createObjectURL.mock.calls[0]?.[0] as Blob;
    expect(await readText(blob)).toMatch(/^member_number,member_name,open_invoices/);
    click.mockRestore();
  });
});

describe('Daily collection report', () => {
  it('shows totals per method that match the mock', async () => {
    const date = todayBusinessDate();
    const { data } = await apiClient.get<DailyCollectionReport>(
      '/billing/reports/daily-collection',
      { params: { date } },
    );
    render(`${BASE}/daily-collection`);
    await screen.findByRole('table', { name: 'Totals by payment method' });

    for (const m of data.byMethod) {
      const r = row('Totals by payment method', PAYMENT_METHOD_LABEL[m.method]);
      expect(r).toHaveTextContent(formatLKR(m.amount));
      expect(r).toHaveTextContent(formatNumber(m.count));
    }
    expect(row('Totals by payment method', 'Grand total')).toHaveTextContent(
      formatLKR(data.grandTotal),
    );
    // Seed: today's cash 15,000 + 10,000 and card 2,550 across both Atlas branches.
    expect(data.grandTotal).toBe(27550);
    expect(data.paymentCount).toBe(3);

    const payments = within(screen.getByRole('table', { name: 'Payments on this day' }));
    expect(payments.getAllByRole('link', { name: /^RCPT-/ })).toHaveLength(3);
  });

  it('sends date and branch, and prints', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const spy = spyOn('/billing/reports/daily-collection');
    const { user } = render(`${BASE}/daily-collection`, 'RECEPTIONIST');
    await screen.findByRole('table', { name: 'Totals by payment method' });

    await user.selectOptions(filters().getByLabelText('Branch'), ATLAS_COLOMBO_BRANCH_ID);
    await waitFor(() => expect(spy.last()).toMatchObject({ branchId: ATLAS_COLOMBO_BRANCH_ID }));
    fireEvent.change(filters().getByLabelText('Date'), { target: { value: '2026-01-02' } });
    await waitFor(() => expect(spy.last()).toMatchObject({ date: '2026-01-02' }));
    expect(await screen.findByText('No payments on this day.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalledTimes(1);
    print.mockRestore();
  });
});

describe('Revenue report', () => {
  it('shows invoiced and collected totals that match the mock', async () => {
    const today = todayBusinessDate();
    const { data } = await apiClient.get<RevenueReport>('/billing/reports/revenue', {
      params: { from: startOfMonth(today), to: today, groupBy: 'DAY' },
    });
    render(`${BASE}/revenue`);
    await screen.findByLabelText('Revenue totals');

    expect(stat('Revenue totals', 'Invoiced')).toBe(formatLKR(data.totals.invoiced));
    expect(stat('Revenue totals', 'Collected')).toBe(formatLKR(data.totals.collected));
    const table = within(screen.getByRole('table', { name: 'Revenue per period' }));
    // header + one row per day + total
    expect(table.getAllByRole('row')).toHaveLength(data.points.length + 2);
    expect(row('Revenue per period', 'Total')).toHaveTextContent(
      `${formatLKR(data.totals.invoiced)}${formatLKR(data.totals.collected)}`,
    );
    expect(screen.getByRole('figure', { name: 'Invoiced and collected per period' })).toBeVisible();
  });

  it('groups by month over the chosen range', async () => {
    const spy = spyOn('/billing/reports/revenue');
    const { user } = render(`${BASE}/revenue?from=2026-01-01&to=2026-12-31`);
    await screen.findByLabelText('Revenue totals');

    await user.selectOptions(filters().getByLabelText('Group by'), 'MONTH');
    await waitFor(() =>
      expect(spy.last()).toMatchObject({ from: '2026-01-01', to: '2026-12-31', groupBy: 'MONTH' }),
    );
    const table = within(screen.getByRole('table', { name: 'Revenue per period' }));
    await waitFor(() => expect(table.getAllByRole('row')).toHaveLength(12 + 2));
  });

  it('does not query a reversed range', async () => {
    const spy = spyOn('/billing/reports/revenue');
    render(`${BASE}/revenue?from=2026-10-10&to=2026-10-01`);
    expect(await screen.findByRole('alert')).toHaveTextContent(/on or before the end date/);
    expect(spy.count()).toBe(0);
  });
});

describe('Payment methods report', () => {
  it('shows count, amount and share per method that match the mock', async () => {
    const from = '2026-01-01';
    const to = todayBusinessDate();
    const { data } = await apiClient.get<PaymentMethodReport>('/billing/reports/payment-methods', {
      params: { from, to },
    });
    render(`${BASE}/payment-methods?from=${from}&to=${to}`);
    await screen.findByLabelText('Payment method totals');

    expect(stat('Payment method totals', 'Collected')).toBe(formatLKR(data.total));
    for (const m of data.methods) {
      const r = row('Payments per method', PAYMENT_METHOD_LABEL[m.method]);
      expect(r).toHaveTextContent(formatLKR(m.amount));
      expect(r).toHaveTextContent(formatPercent(m.share));
    }
    expect(row('Payments per method', 'Total')).toHaveTextContent(formatLKR(data.total));
  });
});

describe('Report access', () => {
  it('sends RECEPTIONIST to daily collection and hides finance reports', async () => {
    const { router } = render(BASE, 'RECEPTIONIST');
    await screen.findByRole('table', { name: 'Totals by payment method' });
    expect(router.state.location.pathname).toBe(`${BASE}/daily-collection`);

    const tabs = within(screen.getByRole('navigation', { name: 'Reports' }));
    expect(tabs.getAllByRole('link').map((l) => l.textContent)).toEqual(['Daily collection']);
  });

  it('opens outstanding first for FINANCE with every report tab', async () => {
    const { router } = render(BASE);
    await screen.findByLabelText('Aging summary');
    expect(router.state.location.pathname).toBe(`${BASE}/outstanding`);
    const tabs = within(screen.getByRole('navigation', { name: 'Reports' }));
    expect(tabs.getAllByRole('link')).toHaveLength(4);
  });
});
