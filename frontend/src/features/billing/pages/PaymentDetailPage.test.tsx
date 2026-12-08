import { screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';

import { apiClient } from '@/lib/api/client';
import type { PageResponse } from '@/lib/api/types';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render';

import { allowSlowRenders } from '../testUtils';
import type { Payment } from '../types';

allowSlowRenders();

/** Seed: today's cash payment split over two invoices (6,000 + 4,000). */
async function splitPayment(): Promise<Payment> {
  const { data } = await apiClient.get<PageResponse<Payment>>('/payments');
  const payment = data.content.find((p) => p.allocations.length === 2);
  if (!payment) throw new Error('seed has a split payment');
  return payment;
}

/** Counts GET receipt.pdf calls and stubs the browser download. */
function spyOnDownloads() {
  let requests = 0;
  server.use(
    http.get(apiUrl('/payments/:id/receipt.pdf'), () => {
      requests += 1;
      return undefined;
    }),
  );
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:receipt');
  Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
  const filenames: string[] = [];
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    filenames.push(this.download);
  });
  return {
    requests: () => requests,
    filenames,
    createObjectURL,
    restore: () => click.mockRestore(),
  };
}

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('PaymentDetailPage', () => {
  it('shows the receipt and links each allocation to its invoice', async () => {
    const payment = await splitPayment();
    renderApp({ route: `/app/billing/payments/${payment.id}`, user: 'FINANCE' });

    expect(
      await screen.findByRole('heading', { level: 1, name: payment.number }),
    ).toBeInTheDocument();
    expect(screen.getByText(payment.member.fullName)).toBeInTheDocument();
    expect(screen.getByText('Reference').nextElementSibling).toHaveTextContent('—');

    const allocations = within(
      screen.getByRole('table', { name: 'Invoices paid by this payment' }),
    );
    for (const a of payment.allocations) {
      const link = allocations.getByRole('link', { name: a.invoiceNumber });
      expect(link).toHaveAttribute('href', `/app/billing/invoices/${a.invoiceId}`);
      expect(link.closest('tr')).toHaveTextContent('LKR');
    }
    expect(allocations.getByText('LKR 6,000.00')).toBeInTheDocument();
    expect(allocations.getByText('LKR 4,000.00')).toBeInTheDocument();
    expect(allocations.getByText('LKR 10,000.00')).toBeInTheDocument();
  });

  it('downloads the receipt PDF through the API client on click', async () => {
    const payment = await splitPayment();
    const downloads = spyOnDownloads();
    const { user } = renderApp({ route: `/app/billing/payments/${payment.id}`, user: 'FINANCE' });

    await user.click(await screen.findByRole('button', { name: 'Download receipt PDF' }));
    await waitFor(() => expect(downloads.filenames).toEqual([`${payment.number}.pdf`]));
    expect(downloads.createObjectURL.mock.calls[0]?.[0]?.type).toBe('application/pdf');
    expect(downloads.requests()).toBe(1);
    downloads.restore();
  });

  it('?download=receipt downloads exactly once, then removes the param', async () => {
    const payment = await splitPayment();
    const downloads = spyOnDownloads();
    const { router } = renderApp({
      route: `/app/billing/payments/${payment.id}?download=receipt&from=toast`,
      user: 'FINANCE',
    });

    await waitFor(() => expect(downloads.filenames).toEqual([`${payment.number}.pdf`]));
    await waitFor(() => expect(router.state.location.search).toBe('?from=toast'));
    expect(router.state.location.pathname).toBe(`/app/billing/payments/${payment.id}`);

    // Re-renders (button state, refetch) never download again.
    await new Promise((r) => setTimeout(r, 50));
    expect(downloads.requests()).toBe(1);
    expect(downloads.filenames).toHaveLength(1);
    downloads.restore();
  });

  it('does not download without the param', async () => {
    const payment = await splitPayment();
    const downloads = spyOnDownloads();
    renderApp({ route: `/app/billing/payments/${payment.id}`, user: 'FINANCE' });
    await screen.findByRole('heading', { level: 1, name: payment.number });
    expect(downloads.requests()).toBe(0);
    downloads.restore();
  });

  it('shows not found for an unknown payment', async () => {
    renderApp({
      route: '/app/billing/payments/ffffffff-ffff-4fff-8fff-ffffffffffff',
      user: 'FINANCE',
    });
    expect(await screen.findByText('Payment not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All payments' })).toBeInTheDocument();
  });
});
