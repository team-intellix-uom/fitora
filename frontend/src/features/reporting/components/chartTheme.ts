import { colors } from '@/styles/tokens';

import { formatMetricValue } from '../metricFormat';
import type { MetricUnit, Series } from '../types';

/**
 * Shared look of the dashboard charts. Colours come from the design tokens: one series
 * uses brand orange; two use brand orange then info blue, in that fixed order (the same
 * pair as billing's report charts). Keep charts to one or two series; any further series
 * is drawn in neutral grey.
 */
export const SERIES_COLORS = [colors.brand.primary, colors.info.DEFAULT] as const;

export const seriesColor = (index: number): string => SERIES_COLORS[index] ?? colors.carbon[400];

export const CHART_THEME = {
  grid: colors.carbon[100],
  axis: colors.carbon[200],
  tick: { fill: colors.muted, fontSize: 12 },
  tooltip: {
    contentStyle: { borderColor: colors.border, borderRadius: 8, fontSize: 12 },
    labelStyle: { color: colors.carbon[900], fontWeight: 600 },
  },
  cursor: colors.carbon[50],
  legend: { fontSize: 12, color: colors.carbon[700] },
} as const;

// A business date is already a Colombo day, so format it in UTC to avoid shifting it.
const shortDayFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
});

/** "2026-12-01" → "1 Dec"; anything else (e.g. "06:00") is returned as is. */
export function formatSeriesX(x: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(x) ? shortDayFmt.format(new Date(`${x}T00:00:00Z`)) : x;
}

const compactFmt = new Intl.NumberFormat('en-LK', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** Short y-axis ticks: 96000 LKR → "LKR 96K", 12.5 percent → "12.5%", 1500 → "1.5K". */
export function formatTick(value: number, unit: MetricUnit): string {
  if (unit === 'LKR') return `LKR ${compactFmt.format(value)}`;
  if (unit === 'percent') return `${compactFmt.format(value)}%`;
  return compactFmt.format(value);
}

export const hasPoints = (series: Series[]): boolean => series.some((s) => s.points.length > 0);

export type ChartRow = { x: string } & Record<string, number | string>;

/** One row per x value (in first-seen order), one column per series key. */
export function toChartRows(series: Series[]): ChartRow[] {
  const rows = new Map<string, ChartRow>();
  for (const s of series) {
    for (const { x, y } of s.points) {
      const row = rows.get(x) ?? { x };
      row[s.key] = y;
      rows.set(x, row);
    }
  }
  return [...rows.values()];
}

/**
 * The chart in words, for screen readers and as a text alternative, e.g.
 * "Revenue per day: 31 points from 1 Dec to 31 Dec. Highest LKR 120,000.00 on 12 Dec,
 * lowest LKR 70,000.00 on 3 Dec, latest LKR 95,000.00."
 */
export function summariseSeries(series: Series[], unit: MetricUnit): string {
  return series
    .filter((s) => s.points.length > 0)
    .map(({ label, points }) => {
      const first = points[0];
      const last = points[points.length - 1];
      if (!first || !last) return '';
      const high = points.reduce((a, b) => (b.y > a.y ? b : a));
      const low = points.reduce((a, b) => (b.y < a.y ? b : a));
      const fmt = (y: number) => formatMetricValue(y, unit);
      const count = points.length === 1 ? '1 point' : `${points.length} points`;
      return (
        `${label}: ${count} from ${formatSeriesX(first.x)} to ${formatSeriesX(last.x)}. ` +
        `Highest ${fmt(high.y)} on ${formatSeriesX(high.x)}, ` +
        `lowest ${fmt(low.y)} on ${formatSeriesX(low.x)}, latest ${fmt(last.y)}.`
      );
    })
    .join(' ');
}
