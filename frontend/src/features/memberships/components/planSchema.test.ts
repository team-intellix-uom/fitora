import { emptyPlanValues, planSchema, valuesToRequest, type PlanFormValues } from './planSchema';

const valid = (overrides: Partial<PlanFormValues> = {}): PlanFormValues => ({
  ...emptyPlanValues('category-1'),
  name: 'Monthly Gold',
  price: 15000,
  ...overrides,
});

const errorPaths = (values: PlanFormValues) => {
  const result = planSchema.safeParse(values);
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
};

describe('planSchema', () => {
  it('accepts a minimal plan', () => {
    expect(errorPaths(valid())).toEqual([]);
  });

  it('caps the duration per unit', () => {
    expect(errorPaths(valid({ durationValue: 37, durationUnit: 'MONTHS' }))).toEqual([
      'durationValue',
    ]);
    expect(errorPaths(valid({ durationValue: 37, durationUnit: 'DAYS' }))).toEqual([]);
  });

  it('needs freeze days only when freezing is allowed', () => {
    expect(errorPaths(valid({ freezeAllowed: true, maxFreezeDaysPerTerm: Number.NaN }))).toEqual([
      'maxFreezeDaysPerTerm',
    ]);
    expect(errorPaths(valid({ freezeAllowed: false, maxFreezeDaysPerTerm: Number.NaN }))).toEqual(
      [],
    );
  });

  it('checks percentages and money decimals', () => {
    expect(
      errorPaths(valid({ price: 10.005, taxRatePercent: 101, maxDiscountPercent: -1 })).sort(),
    ).toEqual(['maxDiscountPercent', 'price', 'taxRatePercent']);
  });

  it('needs a branch for SELECTED_BRANCHES', () => {
    const access = { scope: 'SELECTED_BRANCHES' as const, branchIds: [], timeWindows: [] };
    expect(errorPaths(valid({ access }))).toEqual(['access.branchIds']);
  });

  it('rejects windows that end before they start or overlap on the same day', () => {
    const access = {
      scope: 'ALL_BRANCHES' as const,
      branchIds: [],
      timeWindows: [
        { dayOfWeek: 'MONDAY' as const, start: '10:00', end: '09:00' },
        { dayOfWeek: 'TUESDAY' as const, start: '06:00', end: '12:00' },
        { dayOfWeek: 'TUESDAY' as const, start: '11:00', end: '14:00' },
      ],
    };
    expect(errorPaths(valid({ access }))).toEqual([
      'access.timeWindows.0.end',
      'access.timeWindows.2.start',
    ]);
  });

  it('builds the request: trims, nulls an empty description, zeroes unused fields', () => {
    const request = valuesToRequest(
      valid({
        name: '  Gold  ',
        description: ' ',
        freezeAllowed: false,
        maxFreezeDaysPerTerm: 9,
        access: { scope: 'ALL_BRANCHES', branchIds: ['stale'], timeWindows: [] },
      }),
    );
    expect(request).toMatchObject({
      name: 'Gold',
      description: null,
      maxFreezeDaysPerTerm: 0,
      access: { branchIds: [] },
    });
  });
});
