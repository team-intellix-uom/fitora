import { z } from 'zod';

import { isBusinessDate } from '../lib/time';
import type { MemberPtPackage } from '../types';

/** docs/api/training.md: cancel reason 1–200. */
export const CANCEL_REASON_MAX_LENGTH = 200;

export interface DateRange {
  min: string;
  max: string;
}

/** Days a package can be booked on: from today (or its first day) to its last day. */
export function bookableDates(
  pkg: Pick<MemberPtPackage, 'validFrom' | 'validUntil'>,
  today: string,
): DateRange {
  return { min: pkg.validFrom > today ? pkg.validFrom : today, max: pkg.validUntil };
}

const memberRefSchema = z.object({
  id: z.string(),
  memberNumber: z.string(),
  fullName: z.string(),
});

type Issue = (path: string, message: string) => void;

/** Trainer, day (inside `range` once known) and a free start. */
function checkWhen(
  v: { trainerId: string; date: string; startAt: string },
  range: DateRange | null,
  issue: Issue,
) {
  if (!v.trainerId) issue('trainerId', 'Choose a trainer');
  if (!isBusinessDate(v.date)) issue('date', 'Choose a date');
  else if (range && (v.date < range.min || v.date > range.max))
    issue('date', 'Choose a day the package is valid');
  if (!v.startAt) issue('startAt', 'Choose a time');
}

const issuer =
  (ctx: z.RefinementCtx): Issue =>
  (path, message) =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });

/** Book modal; `range` comes from the chosen package. */
export function createBookSessionSchema(range: DateRange | null) {
  return z
    .object({
      member: memberRefSchema.nullable(),
      memberPtPackageId: z.string(),
      trainerId: z.string(),
      date: z.string(),
      startAt: z.string(),
    })
    .superRefine((v, ctx) => {
      const issue = issuer(ctx);
      if (!v.member) issue('member', 'Choose a member');
      if (!v.memberPtPackageId) issue('memberPtPackageId', 'Choose a package');
      checkWhen(v, range, issue);
    });
}

export type BookSessionFormValues = z.input<ReturnType<typeof createBookSessionSchema>>;

/** Reschedule dialog: the member and package stay. */
export function createRescheduleSchema(range: DateRange | null) {
  return z
    .object({ trainerId: z.string(), date: z.string(), startAt: z.string() })
    .superRefine((v, ctx) => checkWhen(v, range, issuer(ctx)));
}

export type RescheduleFormValues = z.input<ReturnType<typeof createRescheduleSchema>>;

export const cancelSessionSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Enter a reason')
    .max(CANCEL_REASON_MAX_LENGTH, `Use ${CANCEL_REASON_MAX_LENGTH} characters or fewer`),
});

export type CancelSessionFormValues = z.input<typeof cancelSessionSchema>;
