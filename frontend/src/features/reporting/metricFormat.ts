import type { KpiDelta } from '@/components/ui';
import { formatLKR, formatNumber, formatPercent } from '@/lib/utils/format';

import type { DashboardWarning, Metric, MetricUnit } from './types';

/** "LKR 12,500.00", "640", "12.5%". Null is the caller's job ("Unavailable"), never 0. */
export function formatMetricValue(value: number, unit: MetricUnit): string {
  if (unit === 'LKR') return formatLKR(value);
  // The contract sends percent as 12.5, not 0.125.
  if (unit === 'percent') return formatPercent(value / 100);
  return formatNumber(value);
}

export const DELTA_LABEL = 'vs previous period';

/**
 * Change vs the previous period for KpiCard, or undefined when it cannot be worked out
 * (no value, no previous value, or a previous value of 0). Percent metrics change in
 * percentage points ("2.5 pts"); other units as a share of the previous value ("12.5%").
 */
export function metricDelta({ value, previousValue, unit }: Metric): KpiDelta | undefined {
  if (value === null || previousValue === null || previousValue === 0) return undefined;
  const diff = value - previousValue;
  const trend = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
  const size =
    unit === 'percent'
      ? `${formatNumber(Math.abs(diff), 1)} pts`
      : formatPercent(Math.abs(diff) / Math.abs(previousValue));
  return { value: size, trend, label: DELTA_LABEL };
}

/** The warning explaining why `key` is unavailable, if any. */
export function warningFor(key: string, warnings: DashboardWarning[]): string | undefined {
  return warnings.find((w) => w.key === key)?.message;
}
