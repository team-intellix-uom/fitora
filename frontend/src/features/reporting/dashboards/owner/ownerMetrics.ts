import { formatLKR, formatNumber, formatPercent } from '@/lib/utils/format';

import type { DashboardWarning, Metric, Series } from '../../types';

/** KPI order on the owner dashboard (README › Data). Unknown keys follow in response order. */
export const OWNER_KPI_ORDER = [
  'active_members',
  'new_members',
  'revenue',
  'visits_period',
  'expiring_30d',
  'lead_conversion_rate',
] as const;

/** The response's metrics in OWNER_KPI_ORDER, extra metrics appended. */
export function orderMetrics(metrics: Metric[]): Metric[] {
  const rank = (key: string) => {
    const i = (OWNER_KPI_ORDER as readonly string[]).indexOf(key);
    return i === -1 ? OWNER_KPI_ORDER.length : i;
  };
  // Array.prototype.sort is stable, so extra metrics keep their response order.
  return [...metrics].sort((a, b) => rank(a.key) - rank(b.key));
}

/** "LKR 12,500.00", "640", "12.5%". Null is the caller's job ("Unavailable"), never 0. */
export function formatMetricValue(value: number, unit: Metric['unit']): string {
  if (unit === 'LKR') return formatLKR(value);
  // The contract sends percent as 12.5, not 0.125.
  if (unit === 'percent') return formatPercent(value / 100);
  return formatNumber(value);
}

export interface MetricChange {
  direction: 'up' | 'down' | 'flat';
  /** Ratio of the previous value: 0.125 = 12.5 %. Always >= 0. */
  ratio: number;
}

/** Change vs the previous period, or null when it cannot be worked out. */
export function metricChange(
  value: number | null,
  previousValue: number | null,
): MetricChange | null {
  if (value === null || previousValue === null || previousValue === 0) return null;
  const diff = value - previousValue;
  return {
    direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat',
    ratio: Math.abs(diff) / Math.abs(previousValue),
  };
}

/** The warning explaining why `key` is unavailable, if any. */
export function warningFor(key: string, warnings: DashboardWarning[]): string | undefined {
  return warnings.find((w) => w.key === key)?.message;
}

export function findSeries(key: string, series: Series[]): Series | undefined {
  return series.find((s) => s.key === key);
}
