import {
  computeLine,
  computeTotals,
  divideHalfUp,
  percentOf,
  roundMoney,
  subtractMoney,
  sumMoney,
  toCents,
  type LineInput,
} from './money';

const line = (overrides: Partial<LineInput> = {}): LineInput => ({
  quantity: 1,
  unitPrice: 0,
  discountType: 'AMOUNT',
  discountValue: 0,
  taxRate: 0,
  ...overrides,
});

describe('money helpers', () => {
  it('converts to cents without float drift', () => {
    expect(toCents(0.29)).toBe(29);
    expect(toCents(1.005)).toBe(101);
    expect(toCents(2587.5)).toBe(258750);
    expect(toCents(Number.NaN)).toBe(0);
  });

  it('divides HALF_UP, away from zero on .5', () => {
    expect(divideHalfUp(5, 10)).toBe(1);
    expect(divideHalfUp(4, 10)).toBe(0);
    expect(divideHalfUp(15, 10)).toBe(2);
    expect(divideHalfUp(-5, 10)).toBe(-1);
  });

  it('rounds LKR amounts HALF_UP to 2 decimals', () => {
    expect(roundMoney(0.005)).toBe(0.01);
    expect(roundMoney(0.004)).toBe(0);
    expect(roundMoney(10.125)).toBe(10.13);
  });

  it('adds and subtracts exactly', () => {
    expect(sumMoney([0.1, 0.2])).toBe(0.3);
    expect(subtractMoney(15000, 5000.01)).toBe(9999.99);
  });

  it('takes a percent of cents HALF_UP', () => {
    expect(percentOf(333, 50)).toBe(167); // 166.5 -> 167
    expect(percentOf(10000, 12.5)).toBe(1250);
  });
});

describe('invoice maths', () => {
  it('applies an AMOUNT discount, then tax on the discounted amount', () => {
    expect(
      computeLine(
        line({ unitPrice: 2500, discountType: 'AMOUNT', discountValue: 250, taxRate: 15 }),
      ),
    ).toEqual({ lineSubtotal: 2500, discountAmount: 250, lineTax: 337.5, lineTotal: 2587.5 });
  });

  it('applies a PERCENT discount to the line subtotal (same result as the doc example)', () => {
    expect(
      computeLine(
        line({ unitPrice: 2500, discountType: 'PERCENT', discountValue: 10, taxRate: 15 }),
      ),
    ).toEqual({ lineSubtotal: 2500, discountAmount: 250, lineTax: 337.5, lineTotal: 2587.5 });
  });

  it('rounds a PERCENT discount HALF_UP to 2 decimals', () => {
    // 3 × 33.33 = 99.99; 7.5% = 7.49925 -> 7.50
    expect(
      computeLine(
        line({ quantity: 3, unitPrice: 33.33, discountType: 'PERCENT', discountValue: 7.5 }),
      ).discountAmount,
    ).toBe(7.5);
    // 0.10 × 5% = 0.005 -> 0.01
    expect(
      computeLine(line({ unitPrice: 0.1, discountType: 'PERCENT', discountValue: 5 }))
        .discountAmount,
    ).toBe(0.01);
  });

  it('rounds tax HALF_UP per line', () => {
    // 0.10 × 15% = 0.015 -> 0.02
    expect(computeLine(line({ unitPrice: 0.1, taxRate: 15 })).lineTax).toBe(0.02);
  });

  it('sums the rounded line amounts into the invoice totals', () => {
    const totals = computeTotals([
      line({ unitPrice: 2500, discountType: 'PERCENT', discountValue: 10, taxRate: 15 }),
      line({ quantity: 2, unitPrice: 300 }),
      line({ unitPrice: 0.1, taxRate: 15 }),
      line({ unitPrice: 0.1, taxRate: 15 }),
    ]);
    expect(totals).toMatchObject({
      subtotal: 3100.2,
      discountTotal: 250,
      taxTotal: 337.54, // 337.50 + 0.02 + 0.02, not round(0.03)
      total: 3187.74,
    });
  });

  it('treats a blank field as 0 for live totals', () => {
    expect(computeTotals([line({ quantity: Number.NaN, unitPrice: 100 })]).total).toBe(0);
  });
});
