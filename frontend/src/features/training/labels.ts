import { formatDate } from '@/lib/utils/date';

import { dayOfWeekOf, fromMinutes, localPartsOf } from './lib/time';
import type { DayOfWeek, PtSessionStatus } from './types';

export const DAY_LABEL: Record<DayOfWeek, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
};

/** "06:00–12:00" */
export const timeRange = (start: string, end: string) => `${start}–${end}`;

/** "10 sessions × 60 min" */
export const sessionsLabel = (sessionCount: number, minutes: number) =>
  `${sessionCount} session${sessionCount === 1 ? '' : 's'} × ${minutes} min`;

/** "Valid 60 days" */
export const validityLabel = (days: number) => `Valid ${days} day${days === 1 ? '' : 's'}`;

/** "07:00": the Colombo start time of a free slot or session. */
export const slotLabel = (instant: string) => fromMinutes(localPartsOf(instant).minutes);

/** "Mon, 05 Jan 2027" for a business date. */
export const dayLabel = (date: string) =>
  `${DAY_LABEL[dayOfWeekOf(date)].slice(0, 3)}, ${formatDate(date)}`;

/** "Mon, 05 Jan 2027 · 07:00–08:00" (Colombo). */
export const sessionWhen = (startAt: string, endAt: string) =>
  `${dayLabel(localPartsOf(startAt).date)} · ${timeRange(slotLabel(startAt), slotLabel(endAt))}`;

export const SESSION_STATUS_LABEL: Record<PtSessionStatus, string> = {
  BOOKED: 'Booked',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  LATE_CANCELLED: 'Late cancel',
  NO_SHOW: 'No-show',
};
