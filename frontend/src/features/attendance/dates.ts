import { APP_TIME_ZONE } from '@/lib/utils/date';

/**
 * Business-date helpers for attendance. Business dates are `YYYY-MM-DD`
 * strings in Asia/Colombo (docs/api/attendance.md); instants are ISO UTC.
 */

const isoDayFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const hourFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIME_ZONE,
  hour: '2-digit',
  hourCycle: 'h23',
});

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Date-only values carry no time zone, so they are formatted as UTC. */
const shortDayFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
});

/** The Asia/Colombo business date of an instant: "2026-10-20". */
export function colomboDate(instant: Date | string | number): string {
  return isoDayFmt.format(new Date(instant));
}

/** Today in Asia/Colombo. */
export function colomboToday(now: Date = new Date()): string {
  return colomboDate(now);
}

/** Hour of day (0–23) of an instant in Asia/Colombo. */
export function colomboHour(instant: Date | string): number {
  return Number(hourFmt.format(new Date(instant))) % 24;
}

/** "2026-10-20" + 3 → "2026-10-23". */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const next = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  return next.toISOString().slice(0, 10);
}

/** The instant a Colombo business date starts (Sri Lanka has no DST: always +05:30). */
export function startOfColomboDay(date: string): Date {
  return new Date(`${date}T00:00:00+05:30`);
}

/** "2026-10-12" → "12 Oct". */
export function formatShortDate(date: string): string {
  return shortDayFmt.format(new Date(`${date}T00:00:00Z`));
}

/** ISO instant → "08:15" in Asia/Colombo. */
export function formatTime(instant: Date | string): string {
  return timeFmt.format(new Date(instant));
}

/** 6 → "06:00". */
export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}
