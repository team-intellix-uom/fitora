import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';

import { hasFieldErrors } from '@/lib/api/errors';

/**
 * Like applyFieldErrors, but maps the server's `specialisations[i]` (a string in the request) onto
 * the form's `specialisations.i.value` row. Returns true if any field error was applied.
 */
export function applyTrainerFieldErrors<T extends FieldValues>(
  form: { setError: UseFormSetError<T> },
  error: unknown,
): boolean {
  if (!hasFieldErrors(error)) return false;
  error.fieldErrors.forEach((fe, index) => {
    const field = fe.field.replace(/^specialisations\[(\d+)\]$/, 'specialisations.$1.value');
    form.setError(
      field as Path<T>,
      { type: 'server', message: fe.message },
      { shouldFocus: index === 0 },
    );
  });
  return true;
}
