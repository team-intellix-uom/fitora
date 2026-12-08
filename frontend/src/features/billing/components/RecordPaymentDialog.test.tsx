import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';

import { Button } from '@/components/ui';
import { branchStore } from '@/lib/branch/branchStore';
import { ATLAS_COLOMBO_BRANCH_ID } from '@/mocks/db';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';

import { getMemberOpenInvoices } from '../api';
import { MOCK_MEMBERS } from '../mocks';
import { allowSlowRenders } from '../testUtils';
import type { Payment, RecordPaymentRequest } from '../types';

import { RecordPaymentDialog } from './RecordPaymentDialog';

allowSlowRenders();

// Piumi (seeded): MEMBERSHIP invoice 8,000 left (overdue) + PT invoice 11,250 (not yet due).
const MEMBER = MOCK_MEMBERS.piumi;
const BALANCE = '19250';

interface Sent {
  key: string | null;
  body: RecordPaymentRequest;
}

/** Records every POST /payments, then falls through to the billing mock (no response). */
function spyOnPayments({ failFirst = false } = {}) {
  const sent: Sent[] = [];
  server.use(
    http.post(apiUrl('/payments'), async ({ request }) => {
      sent.push({
        key: request.headers.get('Idempotency-Key'),
        body: (await request.clone().json()) as RecordPaymentRequest,
      });
      if (failFirst && sent.length === 1)
        return HttpResponse.json(
          { title: 'Server error', status: 500, code: 'INTERNAL', detail: 'Something went wrong' },
          { status: 500 },
        );
      return undefined;
    }),
  );
  return sent;
}

function Harness({
  invoiceIds,
  onSuccess = () => undefined,
}: {
  invoiceIds?: string[];
  onSuccess?: (payment: Payment) => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open</Button>
      <RecordPaymentDialog
        open={open}
        onClose={() => setOpen(false)}
        memberId={MEMBER}
        invoiceIds={invoiceIds}
        onSuccess={(payment) => {
          onSuccess(payment);
          setOpen(false);
        }}
      />
    </>
  );
}

async function renderDialog(props: Parameters<typeof Harness>[0] = {}) {
  const result = renderWithProviders(<Harness {...props} />);
  await screen.findByRole('table', { name: 'Invoices being paid' });
  return result;
}

const amountInput = () => screen.getByLabelText(/^Amount/);
const methodSelect = () => screen.getByLabelText(/^Method/);
const referenceInput = () => screen.getByRole('textbox');
const submit = () => screen.getByRole('button', { name: 'Record payment' });

beforeEach(() => {
  branchStore.set(ATLAS_COLOMBO_BRANCH_ID);
});

describe('RecordPaymentDialog', () => {
  it("lists the member's open invoices and defaults the amount to the full balance", async () => {
    await renderDialog();
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    // header + 2 invoices + footer
    expect(rows).toHaveLength(4);
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getAllByText('LKR 19,250.00').length).toBeGreaterThan(0);
    expect(amountInput()).toHaveValue(Number(BALANCE));
  });

  it('limits the dialog to the given invoiceIds', async () => {
    const [, pt] = await getMemberOpenInvoices(MEMBER);
    if (!pt) throw new Error('seed: expected two open invoices');
    const sent = spyOnPayments();
    const { user } = await renderDialog({ invoiceIds: [pt.id] });

    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3);
    expect(screen.getByText(pt.number)).toBeInTheDocument();
    expect(amountInput()).toHaveValue(pt.balanceDue);

    await user.click(submit());
    await screen.findByText('Payment recorded');
    expect(sent[0]?.body.allocations).toEqual([{ invoiceId: pt.id, amount: pt.balanceDue }]);
  });

  it.each([
    ['CARD', "Enter the card's last 4 digits or approval code"],
    ['BANK_TRANSFER', 'Enter the bank transfer reference'],
    ['ONLINE', 'Enter the online payment reference'],
  ])('requires a reference for %s and sends nothing without one', async (method, message) => {
    const sent = spyOnPayments();
    const { user } = await renderDialog();

    await user.selectOptions(methodSelect(), method);
    await user.click(submit());
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(sent).toHaveLength(0);

    await user.type(referenceInput(), 'REF-1234');
    await user.click(submit());
    await screen.findByText('Payment recorded');
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toMatchObject({ method, reference: 'REF-1234' });
  });

  it('records a cash payment without a reference', async () => {
    const sent = spyOnPayments();
    const { user } = await renderDialog();

    await user.click(submit());
    await screen.findByText('Payment recorded');
    expect(sent[0]?.body).toMatchObject({ method: 'CASH', reference: null, amount: 19250 });
  });

  it('blocks overpayment', async () => {
    const sent = spyOnPayments();
    const { user } = await renderDialog();

    await user.clear(amountInput());
    await user.type(amountInput(), '19250.01');
    await user.click(submit());
    expect(
      await screen.findByText('Amount cannot be more than the balance of LKR 19,250.00'),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it('allocates a partial payment to the oldest invoice first', async () => {
    const sent = spyOnPayments();
    const { user } = await renderDialog();

    await user.clear(amountInput());
    await user.type(amountInput(), '10000');
    await user.click(submit());
    await screen.findByText('Payment recorded');
    const allocations = sent[0]?.body.allocations ?? [];
    expect(allocations.map((a) => a.amount)).toEqual([8000, 2000]);
  });

  it('reuses the Idempotency-Key on retry and creates a new one per opening', async () => {
    const sent = spyOnPayments({ failFirst: true });
    const { user } = await renderDialog();

    await user.clear(amountInput());
    await user.type(amountInput(), '100');
    await user.click(submit());
    expect(await screen.findByText('Something went wrong')).toBeInTheDocument();

    await user.click(submit());
    await screen.findByText('Payment recorded');
    expect(sent).toHaveLength(2);
    expect(sent[0]?.key).toBeTruthy();
    expect(sent[1]?.key).toBe(sent[0]?.key);

    // The dialog closed on success; a new opening is a new payment attempt.
    await user.click(screen.getByRole('button', { name: 'Open' }));
    await screen.findByRole('table', { name: 'Invoices being paid' });
    await user.clear(amountInput());
    await user.type(amountInput(), '100');
    await user.click(submit());
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent[2]?.key).toBeTruthy();
    expect(sent[2]?.key).not.toBe(sent[0]?.key);
  });

  it('shows a success toast with a receipt link and calls onSuccess', async () => {
    const onSuccess = vi.fn();
    const { user } = await renderDialog({ onSuccess });

    await user.click(submit());
    const toastItem = (await screen.findByText('Payment recorded')).closest('[role="status"]');

    expect(onSuccess).toHaveBeenCalledTimes(1);
    const payment = onSuccess.mock.calls[0]?.[0] as Payment;
    expect(payment.number).toMatch(/^RCPT-\d{4}-\d{6}$/);
    expect(toastItem).toHaveTextContent(`${payment.number} for LKR 19,250.00`);
    expect(screen.getByRole('link', { name: 'Download receipt' })).toHaveAttribute(
      'href',
      `/app/billing/payments/${payment.id}?download=receipt`,
    );
  });
});
