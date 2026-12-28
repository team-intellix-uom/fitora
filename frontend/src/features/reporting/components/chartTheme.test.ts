import type { Series } from '../types';

import { formatSeriesX, formatTick, hasPoints, summariseSeries, toChartRows } from './chartTheme';

const REVENUE: Series = {
  key: 'revenue_daily',
  label: 'Revenue per day',
  points: [
    { x: '2026-12-01', y: 80000 },
    { x: '2026-12-02', y: 120000 },
    { x: '2026-12-03', y: 70000 },
    { x: '2026-12-04', y: 95000 },
  ],
};

describe('chartTheme', () => {
  it('formats x values and ticks', () => {
    expect(formatSeriesX('2026-12-01')).toBe('1 Dec');
    expect(formatSeriesX('06:00')).toBe('06:00');
    expect(formatTick(96000, 'LKR')).toBe('LKR 96K');
    expect(formatTick(12.5, 'percent')).toBe('12.5%');
    expect(formatTick(1500, 'count')).toBe('1.5K');
  });

  it('merges series into one row per x value', () => {
    const visits: Series = {
      key: 'visits',
      label: 'Visits',
      points: [
        { x: '2026-12-01', y: 10 },
        { x: '2026-12-05', y: 12 },
      ],
    };
    expect(toChartRows([REVENUE, visits])).toEqual([
      { x: '2026-12-01', revenue_daily: 80000, visits: 10 },
      { x: '2026-12-02', revenue_daily: 120000 },
      { x: '2026-12-03', revenue_daily: 70000 },
      { x: '2026-12-04', revenue_daily: 95000 },
      { x: '2026-12-05', visits: 12 },
    ]);
  });

  it('tells whether there is anything to draw', () => {
    expect(hasPoints([])).toBe(false);
    expect(hasPoints([{ ...REVENUE, points: [] }])).toBe(false);
    expect(hasPoints([REVENUE])).toBe(true);
  });

  it('summarises a series in words', () => {
    expect(summariseSeries([REVENUE], 'LKR')).toBe(
      'Revenue per day: 4 points from 1 Dec to 4 Dec. Highest LKR 120,000.00 on 2 Dec, ' +
        'lowest LKR 70,000.00 on 3 Dec, latest LKR 95,000.00.',
    );
  });
});
