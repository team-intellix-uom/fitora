import { createSellSchema, START_DATE_IN_PAST_MESSAGE, type SellFormValues } from './sellSchema';

const TODAY = '2026-10-29';
const member = { id: 'm1', memberNumber: 'MEM-000001', fullName: 'Piumi Herath' };

const valid = (overrides: Partial<SellFormValues> = {}): SellFormValues => ({
  member,
  planId: 'plan-1',
  startDate: TODAY,
  discountPercent: 0,
  ...overrides,
});

function errors(values: SellFormValues, maxDiscountPercent: number | null = 10) {
  const schema = createSellSchema({
    plan: maxDiscountPercent === null ? null : { maxDiscountPercent },
    today: TODAY,
  });
  const result = schema.safeParse(values);
  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [i.path.join('.'), i.message]));
}

describe('createSellSchema', () => {
  it('accepts a sale starting today with no discount', () => {
    expect(errors(valid())).toEqual({});
  });

  it('caps the discount at the plan max', () => {
    expect(errors(valid({ discountPercent: 10 }))).toEqual({});
    expect(errors(valid({ discountPercent: 10.01 }))).toEqual({
      discountPercent: 'The max discount for this plan is 10%',
    });
    expect(errors(valid({ discountPercent: 1 }), 0)).toEqual({
      discountPercent: 'This plan allows no discount',
    });
  });

  it('checks the discount range and decimals', () => {
    expect(errors(valid({ discountPercent: -1 }), 100)).toHaveProperty('discountPercent');
    expect(errors(valid({ discountPercent: 101 }), 100)).toHaveProperty('discountPercent');
    expect(errors(valid({ discountPercent: 5.555 }))).toEqual({
      discountPercent: 'At most 2 decimal places',
    });
    expect(errors(valid({ discountPercent: Number.NaN }))).toEqual({
      discountPercent: 'Enter a discount (0 for none)',
    });
  });

  it('keeps the start date between today and 90 days ahead', () => {
    expect(errors(valid({ startDate: '2026-10-28' }))).toEqual({
      startDate: START_DATE_IN_PAST_MESSAGE,
    });
    expect(errors(valid({ startDate: '2027-01-27' }))).toEqual({}); // today + 90
    expect(errors(valid({ startDate: '2027-01-28' }))).toEqual({
      startDate: 'Start within the next 90 days',
    });
    expect(errors(valid({ startDate: '' }))).toEqual({ startDate: 'Enter a start date' });
  });

  it('needs a member and a plan', () => {
    expect(errors(valid({ member: null, planId: '' }), null)).toEqual({
      member: 'Choose a member',
      planId: 'Choose a plan',
    });
  });
});
