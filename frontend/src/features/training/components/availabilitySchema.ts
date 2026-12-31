import { z } from 'zod';

import { timeRange } from '../labels';
import { findAvailabilityOverlaps, openingHoursFor, SLOT_STEP_MINUTES } from '../lib/rules';
import { isTime, toMinutes } from '../lib/time';
import { DAYS_OF_WEEK, type AvailabilitySlot, type OpeningHours } from '../types';

/** docs/api/training.md#availability--trainersuseridavailability */
export const MAX_SLOTS = 50;

const gridTime = z
  .string()
  .refine(isTime, 'Enter a time')
  .refine(
    (v) => !isTime(v) || toMinutes(v) % SLOT_STEP_MINUTES === 0,
    `Use ${SLOT_STEP_MINUTES}-minute steps`,
  );

const slotSchema = z
  .object({
    dayOfWeek: z.enum(DAYS_OF_WEEK, { message: 'Choose a day' }),
    start: gridTime,
    end: gridTime,
    branchId: z.string().min(1, 'Choose a branch'),
  })
  .refine((s) => !isTime(s.start) || !isTime(s.end) || toMinutes(s.end) > toMinutes(s.start), {
    path: ['end'],
    message: 'End after the start',
  });

/**
 * The editor's schema: field checks, then the same overlap and opening-hours rules as the server
 * (lib/rules.ts), reported on the row (`slots.i`) like the server's `slots[i]` field errors.
 */
export function availabilitySchema(openingHours: readonly OpeningHours[]) {
  return z.object({
    slots: z
      .array(slotSchema)
      .max(MAX_SLOTS, `Up to ${MAX_SLOTS} slots`)
      .superRefine((slots, ctx) => {
        const complete = slots.every(
          (s) => isTime(s.start) && isTime(s.end) && toMinutes(s.end) > toMinutes(s.start),
        );
        if (!complete) return;
        findAvailabilityOverlaps(slots).forEach((i) => {
          ctx.addIssue({ code: 'custom', path: [i], message: 'Overlaps another slot that day' });
        });
        slots.forEach((s, i) => {
          if (!s.branchId) return;
          const hours = openingHoursFor(openingHours, s.branchId, s.dayOfWeek);
          if (!hours) {
            ctx.addIssue({ code: 'custom', path: [i], message: 'The branch is closed that day' });
          } else if (
            toMinutes(s.start) < toMinutes(hours.open) ||
            toMinutes(s.end) > toMinutes(hours.close)
          ) {
            ctx.addIssue({
              code: 'custom',
              path: [i],
              message: `Outside opening hours (${timeRange(hours.open, hours.close)})`,
            });
          }
        });
      }),
  });
}

export type AvailabilityFormValues = { slots: AvailabilitySlot[] };

/** Sorted by day, then start; the order the editor groups rows in. */
export function sortSlots(slots: readonly AvailabilitySlot[]): AvailabilitySlot[] {
  return [...slots].sort(
    (a, b) =>
      DAYS_OF_WEEK.indexOf(a.dayOfWeek) - DAYS_OF_WEEK.indexOf(b.dayOfWeek) ||
      a.start.localeCompare(b.start),
  );
}
