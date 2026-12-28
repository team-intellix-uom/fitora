import { APP_TIME_ZONE } from '@/lib/utils/date';

/**
 * Business-date helpers for dashboards. Dates are `YYYY-MM-DD` strings in
 * Asia/Colombo. Same idea as the attendance feature's dates.ts.
 * TODO(ui): use shared helpers once @/lib/utils has them.
 */

const isoDayFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const DAY_MS = 86_400_000;

/** Today in Asia/Colombo: "2026-10-27". */
export function colomboToday(now: Date = new Date()): string {
  return isoDayFmt.format(now);
}

/** "2026-10-20" + 3 → "2026-10-23". */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const next = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  return next.toISOString().slice(0, 10);
}

/** "2026-10-27" → "2026-10-01". */
export function startOfMonth(date: string): string {
  return `${date.slice(0, 8)}01`;
}

/** Days from `from` to `to`, both included: ("2026-10-01", "2026-10-07") → 7. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
}

// A business date is already a Colombo day, so format it in UTC to avoid shifting it.
const longDayFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const formatDay = (date: string) => longDayFmt.format(new Date(`${date}T00:00:00Z`));

/** Dashboard date line: ("2026-12-01", "2026-12-23") → "1 Dec 2026 – 23 Dec 2026". */
export function formatDateLine(from: string, to: string): string {
  return from === to ? formatDay(from) : `${formatDay(from)} – ${formatDay(to)}`;
}

/** A real calendar date in `YYYY-MM-DD` form. */
export function isIsoDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return !Number.isNaN(Date.parse(value)) && addDays(value, 0) === value;
}
