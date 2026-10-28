import { z } from 'zod';

import { hasTwoDecimals } from '../lib/pricing';
import {
  ACCESS_SCOPES,
  DAYS_OF_WEEK,
  DURATION_UNITS,
  type DurationUnit,
  type MembershipPlan,
  type PlanRequest,
} from '../types';

/** Limits from docs/api/memberships.md#post-membership-plans--put-membership-plansid. */
export const NAME_MAX_LENGTH = 100;
export const DESCRIPTION_MAX_LENGTH = 500;
export const MAX_TIME_WINDOWS = 21;
export const DURATION_LIMIT: Record<DurationUnit, number> = {
  DAYS: 365,
  WEEKS: 52,
  MONTHS: 36,
  YEARS: 5,
};

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

const number = (message: string) => z.number({ invalid_type_error: message });
const percent = (label: string) =>
  number(`Enter a ${label} from 0 to 100`)
    .min(0, `Enter a ${label} from 0 to 100`)
    .max(100, `Enter a ${label} from 0 to 100`)
    .refine(hasTwoDecimals, 'At most 2 decimal places');

const timeWindowSchema = z.object({
  dayOfWeek: z.enum(DAYS_OF_WEEK, { message: 'Choose a day' }),
  start: z.string().regex(HH_MM, 'Use HH:mm'),
  end: z.string().regex(HH_MM, 'Use HH:mm'),
});

export const planSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Name is required')
      .max(NAME_MAX_LENGTH, `Use ${NAME_MAX_LENGTH} characters or fewer`),
    categoryId: z.string().min(1, 'Choose a category'),
    description: z
      .string()
      .max(DESCRIPTION_MAX_LENGTH, `Use ${DESCRIPTION_MAX_LENGTH} characters or fewer`),
    durationValue: number('Enter a whole number').int('Enter a whole number').min(1, 'At least 1'),
    durationUnit: z.enum(DURATION_UNITS, { message: 'Choose a unit' }),
    price: number('Enter a price of 0 or more')
      .min(0, 'Enter a price of 0 or more')
      .refine(hasTwoDecimals, 'At most 2 decimal places'),
    taxRatePercent: percent('tax rate'),
    maxDiscountPercent: percent('discount'),
    freezeAllowed: z.boolean(),
    maxFreezeDaysPerTerm: z.union([z.number(), z.nan()]).optional(),
    includesClasses: z.boolean(),
    access: z.object({
      scope: z.enum(ACCESS_SCOPES, { message: 'Choose where the plan is valid' }),
      branchIds: z.array(z.string()),
      timeWindows: z
        .array(timeWindowSchema)
        .max(MAX_TIME_WINDOWS, `Use ${MAX_TIME_WINDOWS} time windows or fewer`),
    }),
  })
  .superRefine((plan, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });

    const limit = DURATION_LIMIT[plan.durationUnit];
    if (plan.durationValue > limit) issue(['durationValue'], `Enter 1 to ${limit}`);

    const days = plan.maxFreezeDaysPerTerm;
    if (
      plan.freezeAllowed &&
      (days === undefined || !Number.isInteger(days) || days < 1 || days > 365)
    )
      issue(['maxFreezeDaysPerTerm'], 'Enter 1 to 365 days');

    if (plan.access.scope === 'SELECTED_BRANCHES' && !plan.access.branchIds.length)
      issue(['access', 'branchIds'], 'Choose at least one branch');

    plan.access.timeWindows.forEach((w, i) => {
      if (!HH_MM.test(w.start) || !HH_MM.test(w.end)) return;
      if (w.end <= w.start) {
        issue(['access', 'timeWindows', i, 'end'], 'End must be after start');
        return;
      }
      const clash = plan.access.timeWindows.some(
        (o, j) => j < i && o.dayOfWeek === w.dayOfWeek && o.start < w.end && w.start < o.end,
      );
      if (clash) issue(['access', 'timeWindows', i, 'start'], 'Overlaps another window that day');
    });
  });

export type PlanFormValues = z.input<typeof planSchema>;

export function emptyPlanValues(categoryId = ''): PlanFormValues {
  return {
    name: '',
    categoryId,
    description: '',
    durationValue: 1,
    durationUnit: 'MONTHS',
    price: Number.NaN,
    taxRatePercent: 0,
    maxDiscountPercent: 0,
    freezeAllowed: false,
    maxFreezeDaysPerTerm: undefined,
    includesClasses: false,
    access: { scope: 'ALL_BRANCHES', branchIds: [], timeWindows: [] },
  };
}

export function planToValues(plan: MembershipPlan): PlanFormValues {
  return {
    name: plan.name,
    categoryId: plan.categoryId,
    description: plan.description ?? '',
    durationValue: plan.durationValue,
    durationUnit: plan.durationUnit,
    price: plan.price,
    taxRatePercent: plan.taxRatePercent,
    maxDiscountPercent: plan.maxDiscountPercent,
    freezeAllowed: plan.freezeAllowed,
    maxFreezeDaysPerTerm: plan.freezeAllowed ? plan.maxFreezeDaysPerTerm : undefined,
    includesClasses: plan.includesClasses,
    access: structuredClone(plan.access),
  };
}

export function valuesToRequest(values: PlanFormValues): PlanRequest {
  const all = values.access.scope === 'ALL_BRANCHES';
  return {
    name: values.name.trim(),
    categoryId: values.categoryId,
    description: values.description.trim() || null,
    durationValue: values.durationValue,
    durationUnit: values.durationUnit,
    price: values.price,
    taxRatePercent: values.taxRatePercent,
    maxDiscountPercent: values.maxDiscountPercent,
    freezeAllowed: values.freezeAllowed,
    maxFreezeDaysPerTerm: values.freezeAllowed ? (values.maxFreezeDaysPerTerm ?? 0) : 0,
    includesClasses: values.includesClasses,
    access: {
      scope: values.access.scope,
      branchIds: all ? [] : values.access.branchIds,
      timeWindows: values.access.timeWindows,
    },
  };
}
