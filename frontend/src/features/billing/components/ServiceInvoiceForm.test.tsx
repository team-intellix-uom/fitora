import { fireEvent, screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

import { branchStore } from '@/lib/branch/branchStore';
import { formatLKR } from '@/lib/utils/format';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { renderWithProviders } from '@/test/render';

import { computeTotals, type LineInput } from '../lib/money';
import { allowSlowRenders, signInAs } from '../testUtils';
import type { Invoice } from '../types';

import { ServiceInvoiceForm } from './ServiceInvoiceForm';

allowSlowRenders();

type TestLine = LineInput & { description: string };

function renderForm(onCreated = vi.fn<(invoice: Invoice) => void>()) {
  const result = renderWithProviders(
    <ServiceInvoiceForm onCreated={onCreated} onCancel={vi.fn()} />,
    { user: signInAs('RECEPTIONIST') },
  );
  return { ...result, onCreated };
}

function line(i: number) {
  return within(screen.getByRole('group', { name: `Line ${i + 1}` }));
}

function setNumber(input: HTMLElement, value: number) {
  fireEvent.change(input, { target: { value: String(value) } });
}

async function fillLine(user: UserEvent, i: number, l: TestLine) {
  const row = line(i);
  await user.type(row.getByLabelText(/^Description/), l.description);
  setNumber(row.getByLabelText(/^Qty/), l.quantity);
  setNumber(row.getByLabelText(/^Unit price/), l.unitPrice);
  await user.selectOptions(row.getByLabelText(/^Discount type/), l.discountType);
  setNumber(row.getByLabelText(/^Discount$/), l.discountValue);
  setNumber(row.getByLabelText(/^Tax %/), l.taxRate);
}

function totalsShown() {
  const dl = screen.getByLabelText('Invoice totals');
  const value = (label: string) =>
    within(dl).getByText(label).nextElementSibling?.textContent ?? '';
  return {
    subtotal: value('Subtotal'),
    discount: value('Discount'),
    tax: value('Tax'),
    total: value('Total'),
  };
}

function expected(lines: TestLine[]) {
  const t = computeTotals(lines);
  return {
    subtotal: formatLKR(t.subtotal),
    discount: t.discountTotal ? `− ${formatLKR(t.discountTotal)}` : formatLKR(0),
    tax: formatLKR(t.taxTotal),
    total: formatLKR(t.total),
  };
}

async function chooseMember(user: UserEvent, name = 'Piumi') {
  await user.type(screen.getByLabelText(/^Member/), name);
  const option = await screen.findByRole('option', { name: /Piumi Herath/ });
  fireEvent.mouseDown(option);
}

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

const L = (partial: Partial<TestLine>): TestLine => ({
  description: 'Item',
  quantity: 1,
  unitPrice: 1000,
  discountType: 'AMOUNT',
  discountValue: 0,
  taxRate: 0,
  ...partial,
});

describe('ServiceInvoiceForm live totals', () => {
  it.each<[string, TestLine[]]>([
    [
      'percent discount + tax',
      [L({ unitPrice: 2500, discountType: 'PERCENT', discountValue: 10, taxRate: 15 })],
    ],
    ['amount discount + tax', [L({ quantity: 2, unitPrice: 300, discountValue: 50, taxRate: 8 })]],
    [
      'rounding (3 × 333.33, 12.5% off, 15% tax)',
      [
        L({
          quantity: 3,
          unitPrice: 333.33,
          discountType: 'PERCENT',
          discountValue: 12.5,
          taxRate: 15,
        }),
      ],
    ],
    [
      'two mixed lines',
      [
        L({
          description: 'Locker',
          unitPrice: 2500,
          discountType: 'PERCENT',
          discountValue: 10,
          taxRate: 15,
        }),
        L({ description: 'Towel', quantity: 2, unitPrice: 300, discountValue: 100, taxRate: 0 }),
      ],
    ],
  ])('matches lib/money for %s', async (_name, lines) => {
    const { user } = renderForm();
    for (const [i, l] of lines.entries()) {
      if (i > 0) await user.click(screen.getByRole('button', { name: 'Add line' }));
      await fillLine(user, i, l);
    }
    expect(totalsShown()).toEqual(expected(lines));
    lines.forEach((l, i) => {
      expect(screen.getByTestId(`line-total-${i}`)).toHaveTextContent(
        formatLKR(computeTotals([l]).total),
      );
    });
  });

  it('updates when a line is removed', async () => {
    const { user } = renderForm();
    await fillLine(user, 0, L({ unitPrice: 1000 }));
    await user.click(screen.getByRole('button', { name: 'Add line' }));
    await fillLine(user, 1, L({ unitPrice: 500 }));
    expect(totalsShown().total).toBe('LKR 1,500.00');

    await user.click(screen.getByRole('button', { name: 'Remove line 2' }));
    expect(totalsShown().total).toBe('LKR 1,000.00');
    expect(screen.getByRole('button', { name: 'Remove line 1' })).toBeDisabled();
  });
});

describe('ServiceInvoiceForm validation', () => {
  it('shows the required-field errors and sends nothing', async () => {
    const { user, onCreated } = renderForm();
    await user.click(screen.getByRole('button', { name: 'Create invoice' }));

    expect(await screen.findByText('Member is required')).toBeInTheDocument();
    expect(screen.getByText('Description is required')).toBeInTheDocument();
    expect(screen.getByText('Unit price must be more than 0')).toBeInTheDocument();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('checks discounts, tax and dates', async () => {
    const { user } = renderForm();
    await chooseMember(user);
    await fillLine(user, 0, L({ quantity: 2, unitPrice: 300, discountValue: 700, taxRate: 120 }));
    fireEvent.change(screen.getByLabelText(/^Due date/), { target: { value: '2000-01-01' } });
    await user.click(screen.getByRole('button', { name: 'Create invoice' }));

    expect(await screen.findByText('Due date cannot be before the issue date')).toBeInTheDocument();
    expect(screen.getByText('Tax must be between 0 and 100%')).toBeInTheDocument();

    setNumber(line(0).getByLabelText(/^Tax %/), 0);
    await user.click(screen.getByRole('button', { name: 'Create invoice' }));
    expect(
      await screen.findByText('Discount cannot be more than the line amount'),
    ).toBeInTheDocument();

    await user.selectOptions(line(0).getByLabelText(/^Discount type/), 'PERCENT');
    setNumber(line(0).getByLabelText(/^Discount$/), 101);
    await user.click(screen.getByRole('button', { name: 'Create invoice' }));
    expect(await screen.findByText('Discount cannot be more than 100%')).toBeInTheDocument();
  });

  it('creates the invoice and hands it back', async () => {
    const { user, onCreated } = renderForm();
    await chooseMember(user);
    const lines = [
      L({
        description: 'Locker',
        unitPrice: 2500,
        discountType: 'PERCENT',
        discountValue: 10,
        taxRate: 15,
      }),
    ];
    await fillLine(user, 0, lines[0] as TestLine);
    await user.click(screen.getByRole('button', { name: 'Create invoice' }));

    await vi.waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    const invoice = onCreated.mock.calls[0]?.[0] as Invoice;
    expect(invoice).toMatchObject({
      source: 'SERVICE',
      status: 'ISSUED',
      member: { fullName: 'Piumi Herath' },
      total: computeTotals(lines).total,
    });
  });
});
