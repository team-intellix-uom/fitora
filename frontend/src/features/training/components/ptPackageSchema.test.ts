import type { PtPackage } from '../types';

import {
  emptyPtPackageValues,
  ptPackageSchema,
  ptPackageToValues,
  SESSION_DURATIONS,
  valuesToPtPackageRequest,
  type PtPackageFormValues,
} from './ptPackageSchema';

const values = (over: Partial<PtPackageFormValues> = {}): PtPackageFormValues => ({
  ...emptyPtPackageValues(),
  name: 'PT Trial 3',
  price: 7500,
  ...over,
});

function issues(v: PtPackageFormValues) {
  const result = ptPackageSchema.safeParse(v);
  return result.success
    ? []
    : result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}

describe('ptPackageSchema', () => {
  it('accepts a valid package', () => {
    expect(issues(values())).toEqual([]);
  });

  it('keeps sessions and validity to whole numbers in range', () => {
    expect(issues(values({ sessionCount: 0, validityDays: 731 }))).toEqual([
      { path: 'sessionCount', message: 'Enter 1 to 200 sessions' },
      { path: 'validityDays', message: 'Enter 1 to 730 days' },
    ]);
    expect(issues(values({ sessionCount: 2.5 }))).toEqual([
      { path: 'sessionCount', message: 'Enter 1 to 200 sessions' },
    ]);
  });

  it('offers session lengths from 15 to 180 minutes in 15-minute steps', () => {
    expect(SESSION_DURATIONS[0]).toBe(15);
    expect(SESSION_DURATIONS.at(-1)).toBe(180);
    expect(SESSION_DURATIONS).toHaveLength(12);
    expect(issues(values({ sessionDurationMinutes: 50 }))).toEqual([
      { path: 'sessionDurationMinutes', message: 'Use 15-minute steps' },
    ]);
  });

  it('needs money and percent with at most 2 decimals', () => {
    expect(issues(values({ price: Number.NaN }))).toEqual([
      { path: 'price', message: 'Enter a price of 0 or more' },
    ]);
    expect(issues(values({ price: 100.005, taxRatePercent: 101 }))).toEqual([
      { path: 'price', message: 'At most 2 decimal places' },
      { path: 'taxRatePercent', message: 'Enter a tax rate from 0 to 100' },
    ]);
    expect(issues(values({ price: 0 }))).toEqual([]);
  });

  it('round-trips a package, with an empty description as null', () => {
    const pkg = {
      name: 'PT Standard 10',
      description: null,
      sessionCount: 10,
      validityDays: 60,
      sessionDurationMinutes: 60,
      price: 23000,
      taxRatePercent: 0,
    };
    const form = ptPackageToValues(pkg as PtPackage);
    expect(form.description).toBe('');
    expect(valuesToPtPackageRequest({ ...form, name: ' PT Standard 10 ' })).toEqual(pkg);
  });
});
