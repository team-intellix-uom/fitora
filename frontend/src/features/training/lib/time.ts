import { APP_TIME_ZONE } from '@/lib/utils/date';

import { DAYS_OF_WEEK, type DayOfWeek } from '../types';

/**
 * Business date and time helpers. A business date is "YYYY-MM-DD" and a time is
 * "HH:mm", both in the gym's timezone (Asia/Colombo, UTC+05:30, no daylight
 * saving); instants are ISO strings in UTC. Maths runs on UTC milliseconds, so the
 * runtime's own timezone never shifts a value.
 */

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
/** Asia/Colombo is UTC+05:30 all year. */
const COLOMBO_OFFSET_MINUTES = 330;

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

const BUSINESS_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isBusinessDate(value: unknown): value is string {
  if (typeof value !== 'string' || !BUSINESS_DATE.test(value)) return false;
  return fromUtcMs(toUtcMs(value)) === value;
}

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isTime(value: unknown): value is string {
  return typeof value === 'string' && HH_MM.test(value);
}

function toUtcMs(date: string): number {
  const [y = 1970, m = 1, d = 1] = date.split('-').map(Number);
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

export function dayOfWeekOf(date: string): DayOfWeek {
  // getUTCDay: 0 = Sunday … 6 = Saturday; DAYS_OF_WEEK starts on Monday.
  const index = (new Date(toUtcMs(date)).getUTCDay() + 6) % 7;
  return DAYS_OF_WEEK[index] as DayOfWeek;
}

/** The first date on or after `from` that falls on one of `days`. */
export function nextDateOn(days: readonly DayOfWeek[], from: string): string {
  for (let i = 0; i < 7; i++) {
    const date = addDays(from, i);
    if (days.includes(dayOfWeekOf(date))) return date;
  }
  throw new Error('nextDateOn needs at least one day');
}

/** "06:30" -> 390 */
export function toMinutes(time: string): number {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return h * 60 + m;
}

/** 390 -> "06:30" */
export function fromMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** The UTC instant of a Colombo date and minute of the day. */
export function instantAt(date: string, minuteOfDay: number): string {
  return new Date(toUtcMs(date) + (minuteOfDay - COLOMBO_OFFSET_MINUTES) * MINUTE_MS).toISOString();
}

/** The Colombo date and minute of the day of an instant. */
export function localPartsOf(instant: string | Date): { date: string; minutes: number } {
  const ms = new Date(instant).getTime() + COLOMBO_OFFSET_MINUTES * MINUTE_MS;
  const dayStart = Math.floor(ms / DAY_MS) * DAY_MS;
  return { date: fromUtcMs(dayStart), minutes: Math.round((ms - dayStart) / MINUTE_MS) };
}

export function addMinutes(instant: string, minutes: number): string {
  return new Date(new Date(instant).getTime() + minutes * MINUTE_MS).toISOString();
}

/** ISO-8601 UTC instant with a "Z" or offset, e.g. "2026-12-29T01:30:00.000Z". */
export function isInstant(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value) &&
    !Number.isNaN(new Date(value).getTime())
  );
}
