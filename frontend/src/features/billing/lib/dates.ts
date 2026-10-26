import { APP_TIME_ZONE } from '@/lib/utils/date';

/**
 * Business-date helpers for billing. A business date is "YYYY-MM-DD" in the
 * gym's timezone (Asia/Colombo); instants (paidAt) are ISO strings in UTC.
 */

const DAY_MS = 86_400_000;

// en-CA formats as YYYY-MM-DD.
const businessDateFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Business date of an instant, e.g. "2026-10-19T20:00:00Z" -> "2026-10-20". */
export function businessDateOf(instant: Date | string): string {
  return businessDateFmt.format(typeof instant === 'string' ? new Date(instant) : instant);
}

/** Today's business date. */
export function todayBusinessDate(now: Date = new Date()): string {
  return businessDateOf(now);
}

function toUtcMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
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

/** "2026-10-19" -> "2026-10" */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** First day of the month of `date`. */
export function startOfMonth(date: string): string {
  return `${monthOf(date)}-01`;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isBusinessDate(value: unknown): value is string {
  return typeof value === 'string' && ISO_DATE.test(value) && fromUtcMs(toUtcMs(value)) === value;
}
