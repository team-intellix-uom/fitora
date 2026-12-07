import type { Membership } from '../types';

import { inclusiveDays, isBusinessDate } from './dates';

/**
 * Client-side freeze rules (docs/api/memberships.md#post-membershipsidfreeze), in the
 * contract's order. Messages match mocks.ts so the dialog reads the same either way.
 */

export type FreezeTarget = Pick<
  Membership,
  'startDate' | 'endDate' | 'totalFrozenDays' | 'remainingFreezeDays'
> & {
  plan: Pick<Membership['plan'], 'freezeAllowed' | 'maxFreezeDaysPerTerm'>;
};

export type FreezeCheck =
  | { ok: true; days: number; remainingAfter: number }
  | {
      ok: false;
      field: 'startDate' | 'endDate' | null;
      code: 'FREEZE_NOT_ALLOWED' | 'FREEZE_DATES_INVALID' | 'FREEZE_LIMIT_EXCEEDED' | null;
      message: string;
    };

export const FREEZE_NOT_ALLOWED_MESSAGE = 'This plan does not allow freezing';

export const freezeLimitMessage = (left: number) =>
  `Only ${Math.max(0, left)} freeze day${left === 1 ? '' : 's'} left on this membership`;

export function checkFreeze({
  membership,
  startDate,
  endDate,
  today,
}: {
  membership: FreezeTarget;
  startDate: string;
  endDate: string;
  today: string;
}): FreezeCheck {
  if (!membership.plan.freezeAllowed)
    return {
      ok: false,
      field: null,
      code: 'FREEZE_NOT_ALLOWED',
      message: FREEZE_NOT_ALLOWED_MESSAGE,
    };

  if (!isBusinessDate(startDate))
    return { ok: false, field: 'startDate', code: null, message: 'Enter a start date' };
  if (!isBusinessDate(endDate))
    return { ok: false, field: 'endDate', code: null, message: 'Enter an end date' };
  if (endDate < startDate)
    return {
      ok: false,
      field: 'endDate',
      code: null,
      message: 'The end date must be on or after the start date',
    };

  if (startDate < today)
    return {
      ok: false,
      field: 'startDate',
      code: 'FREEZE_DATES_INVALID',
      message: 'The freeze cannot start in the past',
    };
  if (startDate < membership.startDate || startDate > membership.endDate)
    return {
      ok: false,
      field: 'startDate',
      code: 'FREEZE_DATES_INVALID',
      message: 'The freeze must start within the membership term',
    };

  const days = inclusiveDays(startDate, endDate);
  const left = membership.remainingFreezeDays;
  if (days > left)
    return {
      ok: false,
      field: 'endDate',
      code: 'FREEZE_LIMIT_EXCEEDED',
      message: freezeLimitMessage(left),
    };

  return { ok: true, days, remainingAfter: left - days };
}
