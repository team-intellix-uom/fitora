import {
  defaultServiceInvoiceValues,
  emptyLine,
  serviceInvoiceSchema,
  toCreateRequest,
  type ServiceInvoiceFormValues,
} from './serviceInvoiceSchema';

const member = { id: 'm1', memberNumber: 'MEM-000001', fullName: 'Nimal Perera' };
type Line = ServiceInvoiceFormValues['lines'][number];

function valid(overrides: Partial<ServiceInvoiceFormValues> = {}): ServiceInvoiceFormValues {
  return {
    ...defaultServiceInvoiceValues('2026-10-18'),
    member,
    lines: [{ ...emptyLine(), description: 'Locker', unitPrice: 2500 }],
    ...overrides,
  };
}

function lineErrors(line: Partial<Line>) {
  const result = serviceInvoiceSchema.safeParse(
    valid({ lines: [{ ...emptyLine(), description: 'Locker', unitPrice: 2500, ...line }] }),
  );
  if (result.success) return {};
  return Object.fromEntries(
    result.error.issues
      .filter((i) => i.path[0] === 'lines')
      .map((i) => [String(i.path[2] ?? i.path[1]), i.message]),
  );
}

describe('service invoice schema', () => {
  it('accepts a valid invoice and builds the request', () => {
    const result = serviceInvoiceSchema.safeParse(valid({ notes: '  Paid at desk ' }));
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(toCreateRequest(result.data)).toEqual({
      memberId: 'm1',
      issueDate: '2026-10-18',
      dueDate: '2026-11-01',
      notes: 'Paid at desk',
      lines: [
        {
          description: 'Locker',
          quantity: 1,
          unitPrice: 2500,
          discountType: 'AMOUNT',
          discountValue: 0,
          taxRate: 0,
        },
      ],
    });
  });

  it('defaults the due date to 14 days after issue', () => {
    expect(defaultServiceInvoiceValues('2026-10-18').dueDate).toBe('2026-11-01');
  });

  it('requires a member and valid dates, due not before issue', () => {
    const errors = serviceInvoiceSchema.safeParse(
      valid({ member: null, issueDate: '', dueDate: '2026-10-17' }),
    );
    expect(errors.success).toBe(false);
    const messages = errors.success ? [] : errors.error.issues.map((i) => i.message);
    expect(messages).toEqual(
      expect.arrayContaining(['Member is required', 'Issue date is required']),
    );

    const before = serviceInvoiceSchema.safeParse(valid({ dueDate: '2026-10-17' }));
    expect(before.success ? [] : before.error.issues.map((i) => i.message)).toEqual([
      'Due date cannot be before the issue date',
    ]);
  });

  it('limits notes to 500 characters and lines to 1–50', () => {
    expect(serviceInvoiceSchema.safeParse(valid({ notes: 'x'.repeat(501) })).success).toBe(false);
    expect(serviceInvoiceSchema.safeParse(valid({ lines: [] })).success).toBe(false);
    const line = { ...emptyLine(), description: 'Towel', unitPrice: 300 };
    expect(serviceInvoiceSchema.safeParse(valid({ lines: Array(51).fill(line) })).success).toBe(
      false,
    );
    expect(serviceInvoiceSchema.safeParse(valid({ lines: Array(50).fill(line) })).success).toBe(
      true,
    );
  });

  it.each<[Partial<Line>, string, string]>([
    [{ description: ' ' }, 'description', 'Description is required'],
    [{ description: 'x'.repeat(201) }, 'description', 'At most 200 characters'],
    [{ quantity: 0 }, 'quantity', 'Quantity must be a whole number of at least 1'],
    [{ quantity: 1.5 }, 'quantity', 'Quantity must be a whole number of at least 1'],
    [{ unitPrice: Number.NaN }, 'unitPrice', 'Unit price must be more than 0'],
    [{ unitPrice: 0 }, 'unitPrice', 'Unit price must be more than 0'],
    [{ unitPrice: 10.005 }, 'unitPrice', 'At most 2 decimal places'],
    [{ discountValue: -1 }, 'discountValue', 'Discount cannot be negative'],
    [
      { discountType: 'PERCENT', discountValue: 100.01 },
      'discountValue',
      'Discount cannot be more than 100%',
    ],
    [
      { quantity: 2, discountType: 'AMOUNT', discountValue: 5000.01 },
      'discountValue',
      'Discount cannot be more than the line amount',
    ],
    [{ taxRate: 100.5 }, 'taxRate', 'Tax must be between 0 and 100%'],
    [{ taxRate: -1 }, 'taxRate', 'Tax must be between 0 and 100%'],
  ])('rejects line %o', (line, field, message) => {
    expect(lineErrors(line)).toEqual({ [field]: message });
  });

  it('accepts the edges: 100% discount, discount equal to the line, 100% tax', () => {
    expect(lineErrors({ discountType: 'PERCENT', discountValue: 100 })).toEqual({});
    expect(lineErrors({ quantity: 2, discountType: 'AMOUNT', discountValue: 5000 })).toEqual({});
    expect(lineErrors({ taxRate: 100 })).toEqual({});
  });
});
