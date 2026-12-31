import { z } from 'zod';

import { daysBetween, isBusinessDate, todayBusinessDate } from '../lib/time';
import type { CreateLeaveRequest } from '../types';

/** docs/api/training.md#leave--trainersuseridleave */
export const MAX_LEAVE_DAYS = 90;
export const REASON_MAX_LENGTH = 200;

export const leaveSchema = z
  .object({
    fromDate: z
      .string()
      .refine(isBusinessDate, 'Enter a start date')
      .refine(
        (v) => !isBusinessDate(v) || v >= todayBusinessDate(),
        'Leave cannot start in the past',
      ),
    toDate: z.string().refine(isBusinessDate, 'Enter an end date'),
    reason: z
      .string()
      .trim()
      .min(1, 'Enter a reason')
      .max(REASON_MAX_LENGTH, `Use ${REASON_MAX_LENGTH} characters or fewer`),
  })
  .superRefine(({ fromDate, toDate }, ctx) => {
    if (!isBusinessDate(fromDate) || !isBusinessDate(toDate)) return;
    if (toDate < fromDate) {
      ctx.addIssue({ code: 'custom', path: ['toDate'], message: 'End on or after the start' });
    } else if (daysBetween(fromDate, toDate) + 1 > MAX_LEAVE_DAYS) {
      ctx.addIssue({
        code: 'custom',
        path: ['toDate'],
        message: `Leave can be up to ${MAX_LEAVE_DAYS} days`,
      });
    }
  });

export type LeaveFormValues = z.infer<typeof leaveSchema>;

export const emptyLeaveValues = (): LeaveFormValues => {
  const today = todayBusinessDate();
  return { fromDate: today, toDate: today, reason: '' };
};

export const leaveValuesToRequest = (values: LeaveFormValues): CreateLeaveRequest => ({
  fromDate: values.fromDate,
  toDate: values.toDate,
  reason: values.reason.trim(),
});
