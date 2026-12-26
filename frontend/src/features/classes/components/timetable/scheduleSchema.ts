import { z } from 'zod';

import {
  addDays,
  daysBetween,
  endsByMidnight,
  isBusinessDate,
  isoWeekday,
  isTime,
  todayBusinessDate,
} from '../../lib/dates';
import { RECURRENCES, type CreateScheduleRequest, type IsoWeekday } from '../../types';
import { CAPACITY_RANGE, DURATION_RANGE } from '../settings/settingsSchemas';

/** docs/api/classes.md#schedules-current-branch: a weekly class runs at most 12 weeks. */
export const MAX_SCHEDULE_WEEKS = 12;

const durationMessage = `Enter ${DURATION_RANGE.min} to ${DURATION_RANGE.max} minutes`;
const capacityMessage = `Enter a whole number of at least ${CAPACITY_RANGE.min}`;

const fields = z.object({
  recurrence: z.enum(RECURRENCES),
  classTypeId: z.string().min(1, 'Choose a class type'),
  roomId: z.string().min(1, 'Choose a room'),
  instructorId: z.string().min(1, 'Choose an instructor'),
  daysOfWeek: z.array(z.custom<IsoWeekday>()),
  /** ONCE: the class date. */
  startDate: z.string().refine(isBusinessDate, 'Enter a date'),
  /** Ignored for ONCE. */
  endDate: z.string(),
  startTime: z.string().refine(isTime, 'Enter a time'),
  durationMinutes: z
    .number({ invalid_type_error: durationMessage })
    .int(durationMessage)
    .min(DURATION_RANGE.min, durationMessage)
    .max(DURATION_RANGE.max, durationMessage),
  capacity: z
    .number({ invalid_type_error: capacityMessage })
    .int(capacityMessage)
    .min(CAPACITY_RANGE.min, capacityMessage),
});

export type ScheduleFormValues = z.infer<typeof fields>;

/** Dates the schedule produces; [] while the dates are incomplete or out of range. */
export function scheduleDates(
  v: Pick<ScheduleFormValues, 'recurrence' | 'daysOfWeek' | 'startDate' | 'endDate'>,
): string[] {
  if (!isBusinessDate(v.startDate)) return [];
  if (v.recurrence === 'ONCE') return [v.startDate];
  if (!isBusinessDate(v.endDate)) return [];
  const span = daysBetween(v.startDate, v.endDate);
  if (span < 0 || span > MAX_SCHEDULE_WEEKS * 7) return [];
  return Array.from({ length: span + 1 }, (_, i) => addDays(v.startDate, i)).filter((date) =>
    v.daysOfWeek.includes(isoWeekday(date)),
  );
}

/** `rooms`: the rooms on offer, for the capacity limit. */
export function scheduleSchema(
  rooms: readonly { id: string; name: string; capacity: number }[],
  today: string = todayBusinessDate(),
) {
  return fields.superRefine((v, ctx) => {
    const fail = (path: keyof ScheduleFormValues, message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });

    const room = rooms.find((r) => r.id === v.roomId);
    if (room && v.capacity > room.capacity)
      fail('capacity', `${room.name} holds at most ${room.capacity} people`);

    if (isTime(v.startTime) && !endsByMidnight(v.startTime, v.durationMinutes))
      fail('durationMinutes', 'Class must end by midnight');

    const startOk = isBusinessDate(v.startDate);
    if (startOk && v.startDate < today) fail('startDate', 'Date cannot be in the past');
    if (v.recurrence === 'ONCE') return;

    if (v.daysOfWeek.length === 0) fail('daysOfWeek', 'Choose at least one day');
    if (!isBusinessDate(v.endDate)) return fail('endDate', 'Enter an end date');
    if (!startOk) return;
    const span = daysBetween(v.startDate, v.endDate);
    if (span < 0) return fail('endDate', 'End date must be on or after the start date');
    if (span > MAX_SCHEDULE_WEEKS * 7)
      return fail('endDate', `At most ${MAX_SCHEDULE_WEEKS} weeks after the start date`);
    if (v.daysOfWeek.length > 0 && scheduleDates(v).length === 0)
      fail('daysOfWeek', 'None of the chosen days fall between the start and end date');
  });
}

export const emptyScheduleValues = (): ScheduleFormValues => ({
  recurrence: 'WEEKLY',
  classTypeId: '',
  roomId: '',
  instructorId: '',
  daysOfWeek: [],
  startDate: todayBusinessDate(),
  endDate: '',
  startTime: '',
  durationMinutes: 60,
  capacity: 20,
});

export function scheduleValuesToRequest(v: ScheduleFormValues): CreateScheduleRequest {
  const weekly = v.recurrence === 'WEEKLY';
  return {
    ...v,
    daysOfWeek: weekly ? [...v.daysOfWeek].sort((a, b) => a - b) : [],
    endDate: weekly ? v.endDate : null,
  };
}
