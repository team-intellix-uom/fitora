import { z } from 'zod';

import { addDays, isBusinessDate } from '../lib/dates';
import { hasTwoDecimals } from '../lib/pricing';
import type { MembershipPlan, SellMembershipRequest } from '../types';

/** docs/api/memberships.md#post-memberships--sell: start within the next 90 days. */
export const MAX_START_DAYS_AHEAD = 90;

export const START_DATE_IN_PAST_MESSAGE = 'The start date cannot be in the past';

export const discountAboveMaxMessage = (max: number) =>
  max === 0 ? 'This plan allows no discount' : `The max discount for this plan is ${max}%`;

const memberRefSchema = z.object({
  id: z.string(),
  memberNumber: z.string(),
  fullName: z.string(),
});

interface TermsContext {
  plan: Pick<MembershipPlan, 'maxDiscountPercent'> | null;
  today: string;
}

const discountSchema = z
  .number({ invalid_type_error: 'Enter a discount (0 for none)' })
  .min(0, 'The discount cannot be negative')
  .max(100, 'The discount cannot be more than 100%')
  .refine(hasTwoDecimals, 'At most 2 decimal places');

/** Start date and discount rules shared by selling and renewing. */
function checkTerms(
  v: { planId: string; startDate: string; discountPercent: number },
  { plan, today }: TermsContext,
  issue: (path: string, message: string) => void,
) {
  if (!v.planId) issue('planId', 'Choose a plan');

  if (!isBusinessDate(v.startDate)) issue('startDate', 'Enter a start date');
  else if (v.startDate < today) issue('startDate', START_DATE_IN_PAST_MESSAGE);
  else if (v.startDate > addDays(today, MAX_START_DAYS_AHEAD))
    issue('startDate', `Start within the next ${MAX_START_DAYS_AHEAD} days`);

  if (plan && Number.isFinite(v.discountPercent) && v.discountPercent > plan.maxDiscountPercent)
    issue('discountPercent', discountAboveMaxMessage(plan.maxDiscountPercent));
}

const issuer =
  (ctx: z.RefinementCtx) =>
  (path: string, message: string): void =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });

/**
 * Sell-form rules. Built per render because the discount cap depends on the chosen
 * plan and "today" is the Colombo business date (lib/dates.ts).
 */
export function createSellSchema(context: TermsContext) {
  return z
    .object({
      member: memberRefSchema.nullable(),
      planId: z.string(),
      startDate: z.string(),
      discountPercent: discountSchema,
    })
    .superRefine((v, ctx) => {
      const issue = issuer(ctx);
      if (!v.member) issue('member', 'Choose a member');
      checkTerms(v, context, issue);
    });
}

/** Renew-dialog rules: the same terms as a sale, the member is fixed. */
export function createRenewSchema(context: TermsContext) {
  return z
    .object({ planId: z.string(), startDate: z.string(), discountPercent: discountSchema })
    .superRefine((v, ctx) => checkTerms(v, context, issuer(ctx)));
}

export type RenewFormValues = z.input<ReturnType<typeof createRenewSchema>>;

export type SellFormValues = z.input<ReturnType<typeof createSellSchema>>;

export function toSellRequest(values: SellFormValues): SellMembershipRequest {
  return {
    memberId: values.member!.id,
    planId: values.planId,
    startDate: values.startDate,
    discountPercent: values.discountPercent,
  };
}
