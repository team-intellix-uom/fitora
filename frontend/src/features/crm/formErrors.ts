import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';

import { toast } from '@/components/ui';
import { getErrorMessage, hasFieldErrors, toApiError } from '@/lib/api/errors';

/**
 * Put the server's fieldErrors on the form, renaming API fields that the form
 * names differently (e.g. `firstFollowUp.dueAt` → `firstDueAt`). Without field
 * errors the message is shown as a toast. Returns the error's code.
 */
export function showServerErrors<T extends FieldValues>(
  form: { setError: UseFormSetError<T> },
  error: unknown,
  rename: Record<string, Path<T>> = {},
): string {
  const err = toApiError(error);
  if (hasFieldErrors(err)) {
    err.fieldErrors.forEach((fe, index) => {
      form.setError(
        (rename[fe.field] ?? fe.field) as Path<T>,
        { type: 'server', message: fe.message },
        { shouldFocus: index === 0 },
      );
    });
  } else {
    toast.error(getErrorMessage(err));
  }
  return err.code;
}
