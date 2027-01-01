import type { DayOfWeek } from './types';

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
