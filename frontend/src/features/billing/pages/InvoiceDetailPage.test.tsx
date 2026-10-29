import { screen, waitFor, within } from '@testing-library/react';

import { apiClient } from '@/lib/api/client';
import type { PageResponse } from '@/lib/api/types';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { renderApp } from '@/test/render';

import { MOCK_MEMBERS } from '../mocks';
import { allowSlowRenders } from '../testUtils';
import type { InvoiceSummary } from '../types';

allowSlowRenders();

async function piumisOverdueInvoice(): Promise<InvoiceSummary> {
  const { data } = await apiClient.get<PageResponse<InvoiceSummary>>(
    `/members/${MOCK_MEMBERS.piumi}/invoices`,
    { params: { open: true } },
  );
  // Seed: membership invoice, 15,000 total, 7,000 paid in two payments.
  return data.content[0] as InvoiceSummary;
}

async function renderDetail(id: string) {
  const result = renderApp({ route: `/app/billing/invoices/${id}`, user: 'RECEPTIONIST' });
  await screen.findByRole('heading', { level: 1 });
  return result;
}

function totalValue(label: string) {
  const dl = screen.getByLabelText('Invoice totals');
  return within(dl).getByText(label).nextElementSibling?.textContent;
}

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('InvoiceDetailPage', () => {
  it('shows the header, items, totals and payments', async () => {
    const invoice = await piumisOverdueInvoice();
    await renderDetail(invoice.id);

    expect(screen.getByRole('heading', { level: 1, name: invoice.number })).toBeInTheDocument();
    expect(screen.getByText('Partially paid')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getByText('Piumi Herath')).toBeInTheDocument();

    const items = within(screen.getByRole('table', { name: 'Invoice items' }));
    expect(items.getByText('Monthly membership - Gold')).toBeInTheDocument();

    expect(totalValue('Total')).toBe('LKR 15,000.00');
    expect(totalValue('Amount paid')).toBe('LKR 7,000.00');
    expect(totalValue('Balance due')).toBe('LKR 8,000.00');

    const payments = within(screen.getByRole('table', { name: 'Payments on this invoice' }));
    expect(payments.getAllByRole('row')).toHaveLength(3); // header + 2
    expect(payments.getByText('Cash')).toBeInTheDocument();
    expect(payments.getByText('Card')).toBeInTheDocument();
  });

  it('downloads the PDF through the API client as a blob', async () => {
    const invoice = await piumisOverdueInvoice();
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:invoice');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe(`${invoice.number}.pdf`);
      expect(this.href).toBe('blob:invoice');
    });

    const { user } = await renderDetail(invoice.id);
    await user.click(screen.getByRole('button', { name: 'Download PDF' }));

    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    const blob = createObjectURL.mock.calls[0]?.[0];
    expect(blob).toBeInstanceOf(Blob);
    expect(blob?.type).toBe('application/pdf');
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:invoice'));
    click.mockRestore();
  });

  it('records a payment for this invoice and refreshes', async () => {
    const invoice = await piumisOverdueInvoice();
    const { user } = await renderDetail(invoice.id);

    await user.click(screen.getByRole('button', { name: 'Record payment' }));
    const dialog = within(await screen.findByRole('dialog'));
    const amount = await dialog.findByLabelText(/^Amount/);
    expect(amount).toHaveValue(8000);
    // Only this invoice, not Piumi's other open one.
    expect(dialog.getAllByText(/^INV-/)).toHaveLength(1);

    await user.clear(amount);
    await user.type(amount, '3000');
    await user.click(dialog.getByRole('button', { name: 'Record payment' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(totalValue('Balance due')).toBe('LKR 5,000.00'));
    expect(totalValue('Amount paid')).toBe('LKR 10,000.00');
    const payments = within(screen.getByRole('table', { name: 'Payments on this invoice' }));
    expect(payments.getAllByRole('row')).toHaveLength(4);
  });

  it('hides Record payment on a paid invoice', async () => {
    const { data } = await apiClient.get<PageResponse<InvoiceSummary>>('/invoices', {
      params: { status: 'PAID' },
    });
    const paid = data.content[0] as InvoiceSummary;
    await renderDetail(paid.id);
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Record payment' })).not.toBeInTheDocument();
  });

  it('shows not found for an unknown invoice', async () => {
    renderApp({
      route: '/app/billing/invoices/ffffffff-ffff-4fff-8fff-ffffffffffff',
      user: 'FINANCE',
    });
    expect(await screen.findByText('Invoice not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All invoices' })).toBeInTheDocument();
  });
});
