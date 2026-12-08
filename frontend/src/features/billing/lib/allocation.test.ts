import { allocatePayment, totalBalance } from './allocation';

const invoices = [
  { id: 'old', balanceDue: 8000 },
  { id: 'new', balanceDue: 11250.5 },
];

describe('allocatePayment', () => {
  it('pays every invoice in full for the full balance', () => {
    expect(allocatePayment(invoices, 19250.5)).toEqual([
      { invoiceId: 'old', amount: 8000 },
      { invoiceId: 'new', amount: 11250.5 },
    ]);
  });

  it('fills the oldest invoice first and spills the rest into the next', () => {
    expect(allocatePayment(invoices, 10000)).toEqual([
      { invoiceId: 'old', amount: 8000 },
      { invoiceId: 'new', amount: 2000 },
    ]);
  });

  it('leaves out invoices that receive nothing', () => {
    expect(allocatePayment(invoices, 2500)).toEqual([{ invoiceId: 'old', amount: 2500 }]);
    expect(allocatePayment(invoices, 0)).toEqual([]);
  });

  it('works in exact cents', () => {
    const cents = [
      { id: 'a', balanceDue: 0.1 },
      { id: 'b', balanceDue: 0.2 },
    ];
    expect(allocatePayment(cents, 0.3)).toEqual([
      { invoiceId: 'a', amount: 0.1 },
      { invoiceId: 'b', amount: 0.2 },
    ]);
    expect(totalBalance(cents)).toBe(0.3);
  });

  it('never allocates more than the balance', () => {
    const allocations = allocatePayment(invoices, 99999);
    expect(allocations.reduce((t, a) => t + a.amount, 0)).toBe(totalBalance(invoices));
  });
});
