import { PAYMENT_METHODS } from '../types';

import { createRecordPaymentSchema, type RecordPaymentValues } from './recordPaymentSchema';

const schema = createRecordPaymentSchema(19250);

function errorsOf(values: Partial<RecordPaymentValues>) {
  const result = schema.safeParse({ amount: 1000, method: 'CASH', reference: '', ...values });
  return result.success ? {} : result.error.flatten().fieldErrors;
}

describe('record payment schema', () => {
  it('allows cash without a reference', () => {
    expect(errorsOf({ method: 'CASH', reference: '' })).toEqual({});
  });

  it.each([
    ['CARD', "Enter the card's last 4 digits or approval code"],
    ['BANK_TRANSFER', 'Enter the bank transfer reference'],
    ['ONLINE', 'Enter the online payment reference'],
  ] as const)('requires a reference for %s', (method, message) => {
    expect(errorsOf({ method, reference: '   ' }).reference).toEqual([message]);
    expect(errorsOf({ method, reference: 'AUTH 448812' })).toEqual({});
  });

  it('accepts any card reference text (no format check)', () => {
    expect(errorsOf({ method: 'CARD', reference: '4242' })).toEqual({});
  });

  it('limits the reference to 100 characters for every method', () => {
    for (const method of PAYMENT_METHODS)
      expect(errorsOf({ method, reference: 'x'.repeat(101) }).reference).toEqual([
        'At most 100 characters',
      ]);
  });

  it('allows a partial payment and the full balance', () => {
    expect(errorsOf({ amount: 0.01 })).toEqual({});
    expect(errorsOf({ amount: 19250 })).toEqual({});
  });

  it('blocks overpayment', () => {
    expect(errorsOf({ amount: 19250.01 }).amount).toEqual([
      'Amount cannot be more than the balance of LKR 19,250.00',
    ]);
  });

  it('rejects zero, negative, empty and 3-decimal amounts', () => {
    expect(errorsOf({ amount: 0 }).amount).toEqual(['Amount must be more than 0']);
    expect(errorsOf({ amount: -5 }).amount).toEqual(['Amount must be more than 0']);
    expect(errorsOf({ amount: Number.NaN }).amount).toEqual(['Enter an amount']);
    expect(errorsOf({ amount: 10.005 }).amount).toEqual(['At most 2 decimal places']);
  });
});
