import type { RevenueGroupBy } from '../types';

import { daysBetween, isBusinessDate, startOfMonth } from './dates';

/**
 * Report filters live in the URL (like the list filters) so a report can be
 * shared or reloaded. Missing or malformed values fall back to defaults.
 */

/** Revenue and payment-method ranges are capped by the API (docs/api/billing.md#reports). */
export const MAX_RANGE_DAYS = 366;

export const OUTSTANDING_PAGE_SIZE = 20;

export const REPORT_FILTER_KEYS = ['date', 'asOf', 'from', 'to', 'groupBy', 'branchId'] as const;
export type ReportFilterKey = (typeof REPORT_FILTER_KEYS)[number];

/** A business date from the URL, or `fallback`. */
export function readDate(sp: URLSearchParams, key: string, fallback: string): string {
  const value = sp.get(key);
  return isBusinessDate(value) ? value : fallback;
}

export function readBranchId(sp: URLSearchParams): string | undefined {
  return sp.get('branchId') || undefined;
}

export interface DateRange {
  from: string;
  to: string;
  /** Set when the range cannot be sent; the page shows it instead of querying. */
  error: string | null;
}

/** `from`/`to` from the URL; default is the current month up to today. */
export function readRange(sp: URLSearchParams, today: string): DateRange {
  const from = readDate(sp, 'from', startOfMonth(today));
  const to = readDate(sp, 'to', today);
  return { from, to, error: rangeError(from, to) };
}

export function rangeError(from: string, to: string): string | null {
  const days = daysBetween(from, to);
  if (days < 0) return 'The start date must be on or before the end date.';
  // Both ends count, so 366 days means daysBetween = 365.
  if (days + 1 > MAX_RANGE_DAYS) return `Pick a range of at most ${MAX_RANGE_DAYS} days.`;
  return null;
}

export function readGroupBy(sp: URLSearchParams): RevenueGroupBy {
  return sp.get('groupBy') === 'MONTH' ? 'MONTH' : 'DAY';
}

const dayLabel = new Intl.DateTimeFormat('en-LK', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const monthLabel = new Intl.DateTimeFormat('en-LK', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "2026-10-05" -> "Oct 5"; "2026-10" -> "Oct 2026". Periods are calendar values, read as UTC. */
export function periodLabel(period: string, groupBy: RevenueGroupBy): string {
  return groupBy === 'MONTH'
    ? monthLabel.format(new Date(`${period}-01T00:00:00Z`))
    : dayLabel.format(new Date(`${period}T00:00:00Z`));
}
