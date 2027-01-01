import { z } from 'zod';

import { addDays, isBusinessDate } from '../lib/time';
import type { SellPtPackageRequest } from '../types';

/** docs/api/training.md#post-member-pt-packages--sell: `validFrom ≤ today + 90`. */
export const MAX_START_DAYS_AHEAD = 90;

export const START_DATE_IN_PAST_MESSAGE = 'The start date cannot be in the past';

const memberRefSchema = z.object({
  id: z.string(),
  memberNumber: z.string(),
  fullName: z.string(),
});

/** Sell-form rules; built per render because "today" is the Colombo business date. */
export function createPtSellSchema(today: string) {
  return z
    .object({
      member: memberRefSchema.nullable(),
      packageId: z.string(),
      validFrom: z.string(),
    })
    .superRefine((v, ctx) => {
      const issue = (path: string, message: string) =>
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
      if (!v.member) issue('member', 'Choose a member');
      if (!v.packageId) issue('packageId', 'Choose a package');
      if (!isBusinessDate(v.validFrom)) issue('validFrom', 'Enter a start date');
      else if (v.validFrom < today) issue('validFrom', START_DATE_IN_PAST_MESSAGE);
      else if (v.validFrom > addDays(today, MAX_START_DAYS_AHEAD))
        issue('validFrom', `Start within the next ${MAX_START_DAYS_AHEAD} days`);
    });
}

export type PtSellFormValues = z.input<ReturnType<typeof createPtSellSchema>>;

export function toSellPtPackageRequest(values: PtSellFormValues): SellPtPackageRequest {
  return {
    memberId: values.member!.id,
    packageId: values.packageId,
    validFrom: values.validFrom,
  };
}
