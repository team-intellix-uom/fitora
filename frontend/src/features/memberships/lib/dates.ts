import { APP_TIME_ZONE } from '@/lib/utils/date';

import type { DurationUnit } from '../types';

/**
 * Business-date helpers. A business date is "YYYY-MM-DD" in the gym's timezone
 * (Asia/Colombo); instants are ISO strings in UTC. All maths runs on UTC midnights,
 * so daylight saving or the runtime's own timezone never shifts a date.
 */

const DAY_MS = 86_400_000;

// en-CA formats as YYYY-MM-DD.
const businessDateFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's business date in Colombo. */
export function todayBusinessDate(now: Date = new Date()): string {
  return businessDateFmt.format(now);
}

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y ?? 1970, m ?? 1, d ?? 1];
}

function toUtcMs(date: string): number {
  const [y, m, d] = parts(date);
  return Date.UTC(y, m - 1, d);
}

function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** Inclusive length of [start, end] in days. */
export function inclusiveDays(start: string, end: string): number {
  return daysBetween(start, end) + 1;
}

/** Calendar months, clamped to the last day of the month (Java plusMonths). */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = parts(date);
  const monthIndex = m - 1 + months;
  const year = y + Math.floor(monthIndex / 12);
  const month = ((monthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return fromUtcMs(Date.UTC(year, month, Math.min(d, lastDay)));
}

/** docs/api/memberships.md#term-dates: start + duration − 1 day (inclusive end). */
export function termEndDate(startDate: string, value: number, unit: DurationUnit): string {
  const after =
    unit === 'DAYS'
      ? addDays(startDate, value)
      : unit === 'WEEKS'
        ? addDays(startDate, value * 7)
        : unit === 'MONTHS'
          ? addMonths(startDate, value)
          : addMonths(startDate, value * 12);
  return addDays(after, -1);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isBusinessDate(value: unknown): value is string {
  return typeof value === 'string' && ISO_DATE.test(value) && fromUtcMs(toUtcMs(value)) === value;
}

/** "1 month", "3 months", "1 year", "10 days". */
export function formatDuration(value: number, unit: DurationUnit): string {
  const word = unit.slice(0, -1).toLowerCase();
  return `${value} ${value === 1 ? word : `${word}s`}`;
}
