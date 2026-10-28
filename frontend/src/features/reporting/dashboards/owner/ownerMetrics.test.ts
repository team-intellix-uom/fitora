import type { Metric } from '../../types';

import { niceMax } from './charts/BarChart';
import {
  formatMetricValue,
  formatSeriesX,
  metricChange,
  orderMetrics,
  warningFor,
} from './ownerMetrics';

const metric = (key: string): Metric => ({
  key,
  label: key,
  value: 1,
  unit: 'count',
  previousValue: 1,
});

describe('orderMetrics', () => {
  it('puts known keys in README order and keeps extras at the end', () => {
    const ordered = orderMetrics(
      ['extra_b', 'revenue', 'lead_conversion_rate', 'extra_a', 'active_members'].map(metric),
    );
    expect(ordered.map((m) => m.key)).toEqual([
      'active_members',
      'revenue',
      'lead_conversion_rate',
      'extra_b',
      'extra_a',
    ]);
  });
});

describe('formatMetricValue', () => {
  it('formats LKR, counts and percent (sent as 12.5)', () => {
    expect(formatMetricValue(96000, 'LKR')).toBe('LKR 96,000.00');
    expect(formatMetricValue(1234, 'count')).toBe('1,234');
    expect(formatMetricValue(12.5, 'percent')).toBe('12.5%');
  });
});

describe('metricChange', () => {
  it('compares with the previous period', () => {
    expect(metricChange(110, 100)).toEqual({ direction: 'up', ratio: 0.1 });
    expect(metricChange(75, 100)).toEqual({ direction: 'down', ratio: 0.25 });
    expect(metricChange(100, 100)).toEqual({ direction: 'flat', ratio: 0 });
  });

  it('is null when either value is missing or the previous is 0', () => {
    expect(metricChange(null, 100)).toBeNull();
    expect(metricChange(100, null)).toBeNull();
    expect(metricChange(100, 0)).toBeNull();
  });
});

describe('warningFor', () => {
  it('finds the warning with the same key', () => {
    const warnings = [{ key: 'a', message: 'A is down' }];
    expect(warningFor('a', warnings)).toBe('A is down');
    expect(warningFor('b', warnings)).toBeUndefined();
  });
});

describe('formatSeriesX', () => {
  it('shortens business dates and leaves other labels alone', () => {
    expect(formatSeriesX('2026-10-12')).toBe('12 Oct');
    expect(formatSeriesX('06:00')).toBe('06:00');
  });
});

describe('niceMax', () => {
  it('rounds the top of the axis up to a round number', () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(87)).toBe(100);
    expect(niceMax(96_000)).toBe(100_000);
    expect(niceMax(1_240_000)).toBe(1_500_000);
  });
});
