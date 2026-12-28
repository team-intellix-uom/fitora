import { DELTA_LABEL, formatMetricValue, metricDelta, warningFor } from './metricFormat';
import type { Metric } from './types';

const metric = (over: Partial<Metric>): Metric => ({
  key: 'visits_period',
  label: 'Visits',
  value: 120,
  unit: 'count',
  previousValue: 100,
  ...over,
});

describe('formatMetricValue', () => {
  it('formats by unit', () => {
    expect(formatMetricValue(1240, 'count')).toBe('1,240');
    expect(formatMetricValue(96000, 'LKR')).toBe('LKR 96,000.00');
    expect(formatMetricValue(12.5, 'percent')).toBe('12.5%');
  });
});

describe('metricDelta', () => {
  it('gives the change as a share of the previous value', () => {
    expect(metricDelta(metric({ value: 120, previousValue: 100 }))).toEqual({
      value: '20%',
      trend: 'up',
      label: DELTA_LABEL,
    });
    expect(metricDelta(metric({ value: 75, previousValue: 100 }))).toMatchObject({
      value: '25%',
      trend: 'down',
    });
    expect(metricDelta(metric({ value: 100, previousValue: 100 }))?.trend).toBe('flat');
  });

  it('gives percent metrics in percentage points', () => {
    expect(metricDelta(metric({ unit: 'percent', value: 14.5, previousValue: 12 }))).toMatchObject({
      value: '2.5 pts',
      trend: 'up',
    });
  });

  it('has no change without both values or with a previous value of 0', () => {
    expect(metricDelta(metric({ value: null }))).toBeUndefined();
    expect(metricDelta(metric({ previousValue: null }))).toBeUndefined();
    expect(metricDelta(metric({ previousValue: 0 }))).toBeUndefined();
  });
});

describe('warningFor', () => {
  it('finds the warning with the metric key', () => {
    const warnings = [{ key: 'refunds_total', message: 'Refunds are unavailable.' }];
    expect(warningFor('refunds_total', warnings)).toBe('Refunds are unavailable.');
    expect(warningFor('revenue', warnings)).toBeUndefined();
  });
});
