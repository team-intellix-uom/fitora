import type { UseFormReturn } from 'react-hook-form';

import { getErrorMessage, hasFieldErrors, isApiError } from '@/lib/api/errors';

import { TRAINING_ERROR_CODES } from '../types';

import { START_DATE_IN_PAST_MESSAGE, type PtSellFormValues } from './ptSellSchema';

/**
 * Puts a sell error where it belongs: the start date, the package or the member
 * field, then server fieldErrors on theirs (memberId on the member picker).
 * Returns the message for a banner when nothing was applied (BRANCH_REQUIRED, …),
 * otherwise null.
 */
export function applyPtSaleError(
  form: Pick<UseFormReturn<PtSellFormValues>, 'setError'>,
  error: unknown,
): string | null {
  if (isApiError(error)) {
    const C = TRAINING_ERROR_CODES;
    const onField = (name: 'member' | 'packageId' | 'validFrom', message: string) => {
      form.setError(name, { message }, { shouldFocus: true });
      return null;
    };
    switch (error.code) {
      case C.startDateInPast:
        return onField('validFrom', START_DATE_IN_PAST_MESSAGE);
      case C.packageArchived:
        return onField('packageId', 'This package has just been archived. Choose another.');
      case C.memberArchived:
        return onField('member', 'This member is archived. Restore them before selling.');
      case C.memberNotFound:
        return onField('member', 'This member no longer exists. Choose another.');
    }
  }
  if (hasFieldErrors(error)) {
    // The request says memberId; the form holds the picked member.
    error.fieldErrors.forEach((fe, index) => {
      const field = fe.field === 'memberId' ? 'member' : fe.field;
      if (field === 'member' || field === 'packageId' || field === 'validFrom')
        form.setError(field, { type: 'server', message: fe.message }, { shouldFocus: index === 0 });
    });
    return null;
  }
  return getErrorMessage(error);
}
