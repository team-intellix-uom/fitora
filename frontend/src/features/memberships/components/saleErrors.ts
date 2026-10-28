import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';

import { applyFieldErrors, getErrorMessage, isApiError } from '@/lib/api/errors';

import { MEMBERSHIP_ERROR_CODES } from '../types';

import { START_DATE_IN_PAST_MESSAGE } from './sellSchema';

/**
 * Puts a sell/renew error where it belongs: START_DATE_IN_PAST and DISCOUNT_ABOVE_MAX
 * on their fields, server fieldErrors on theirs. Returns the message for a banner
 * when nothing was applied (overlap, archived member or plan, …), otherwise null.
 */
export function applySaleError<
  T extends FieldValues & { startDate: string; discountPercent: number },
>(form: { setError: UseFormSetError<T> }, error: unknown): string | null {
  if (isApiError(error)) {
    if (error.code === MEMBERSHIP_ERROR_CODES.startDateInPast) {
      form.setError(
        'startDate' as Path<T>,
        { message: START_DATE_IN_PAST_MESSAGE },
        {
          shouldFocus: true,
        },
      );
      return null;
    }
    if (error.code === MEMBERSHIP_ERROR_CODES.discountAboveMax) {
      form.setError(
        'discountPercent' as Path<T>,
        { message: error.detail ?? 'The discount is above the max for this plan' },
        { shouldFocus: true },
      );
      return null;
    }
  }
  return applyFieldErrors(form, error) ? null : getErrorMessage(error);
}
