import { APP_TIME_ZONE } from '@/lib/utils/date';

import type { IsoWeekday } from '../types';

/**
 * Business-date helpers for classes. A business date is "YYYY-MM-DD" and a time
 * "HH:mm", both wall clock in the gym's timezone (Asia/Colombo, UTC+05:30, no DST).
 */

const DAY_MS = 86_400_000;
const MINUTES_PER_DAY = 24 * 60;
const COLOMBO_OFFSET = '+05:30';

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

function minutesOfDay(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** ISO weekday of a business date: 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: string): IsoWeekday {
  const day = new Date(toUtcMs(date)).getUTCDay();
  return (day === 0 ? 7 : day) as IsoWeekday;
}

/** Monday of the week that contains `date`. */
export function startOfWeek(date: string): string {
  return addDays(date, 1 - isoWeekday(date));
}

/** The 7 dates Monday … Sunday of the week starting `monday`. */
export function weekDates(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** "06:30" + 45 -> "07:15"; "23:00" + 60 -> "00:00". */
export function addMinutes(time: string, minutes: number): string {
  const total = (minutesOfDay(time) + minutes) % MINUTES_PER_DAY;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Classes must not run past midnight; ending exactly at 24:00 is fine (docs/api/classes.md). */
export function endsByMidnight(startTime: string, durationMinutes: number): boolean {
  return minutesOfDay(startTime) + durationMinutes <= MINUTES_PER_DAY;
}

/** UTC instant of a Colombo wall-clock date + time. */
export function colomboInstant(date: string, time: string): string {
  return new Date(`${date}T${time}:00${COLOMBO_OFFSET}`).toISOString();
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isBusinessDate(value: unknown): value is string {
  return typeof value === 'string' && ISO_DATE.test(value) && fromUtcMs(toUtcMs(value)) === value;
}

export function isTime(value: unknown): value is string {
  return typeof value === 'string' && TIME.test(value);
}

const dayLabelFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  weekday: 'short',
  day: '2-digit',
  month: 'short',
});

/** "2026-10-29" -> "Thu, 29 Oct" */
export function formatDay(date: string): string {
  return dayLabelFmt.format(new Date(toUtcMs(date)));
}
