import { isAxiosError } from 'axios';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';

import type { FieldError, ProblemDetail } from './types';

export const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
export const TIMEOUT_ERROR_CODE = 'TIMEOUT';
export const UNKNOWN_ERROR_CODE = 'UNKNOWN';

/** Normalised error thrown by every request made through the api client. */
export class ApiError extends Error {
  override readonly name = 'ApiError';
  readonly status: number;
  readonly code: string;
  readonly title: string;
  readonly detail?: string;
  readonly fieldErrors: FieldError[];

  constructor(init: {
    status: number;
    code: string;
    title: string;
    detail?: string;
    fieldErrors?: FieldError[];
  }) {
    super(init.detail ?? init.title);
    this.status = init.status;
    this.code = init.code;
    this.title = init.title;
    this.detail = init.detail;
    this.fieldErrors = init.fieldErrors ?? [];
  }

  get isClientError(): boolean {
    return this.status >= 400 && this.status < 500;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function hasFieldErrors(error: unknown): error is ApiError {
  return isApiError(error) && error.fieldErrors.length > 0;
}

function isProblemDetail(data: unknown): data is ProblemDetail {
  return typeof data === 'object' && data !== null && ('title' in data || 'status' in data);
}

function sanitizeFieldErrors(raw: unknown): FieldError[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) return [];
    const { field, message, code } = item as Record<string, unknown>;
    if (typeof field !== 'string' || typeof message !== 'string') return [];
    return [{ field, message, ...(typeof code === 'string' ? { code } : {}) }];
  });
}

/** Convert anything thrown by axios (or elsewhere) into an ApiError. */
export function toApiError(error: unknown): ApiError {
  if (isApiError(error)) return error;

  if (isAxiosError<unknown>(error)) {
    if (error.response) {
      const { status, data } = error.response;
      if (isProblemDetail(data)) {
        return new ApiError({
          status: data.status ?? status,
          code: data.code ?? `HTTP_${status}`,
          title: data.title ?? 'Request failed',
          detail: data.detail,
          fieldErrors: sanitizeFieldErrors(data.fieldErrors),
        });
      }
      return new ApiError({
        status,
        code: `HTTP_${status}`,
        title: error.response.statusText || 'Request failed',
      });
    }
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return new ApiError({
        status: 0,
        code: TIMEOUT_ERROR_CODE,
        title: 'Request timed out',
        detail: 'The server took too long to respond. Please try again.',
      });
    }
    return new ApiError({
      status: 0,
      code: NETWORK_ERROR_CODE,
      title: 'Network error',
      detail: 'Could not reach the server. Check your connection.',
    });
  }

  return new ApiError({
    status: 0,
    code: UNKNOWN_ERROR_CODE,
    title: 'Unexpected error',
    detail: error instanceof Error ? error.message : undefined,
  });
}

/** Human-readable message for toasts / alerts. */
export function getErrorMessage(error: unknown): string {
  const e = toApiError(error);
  return e.detail ?? e.title;
}

/**
 * Map server-side field errors onto a React Hook Form instance.
 * Returns true if at least one field error was applied.
 *
 *   onError: (err) => { if (!applyFieldErrors(form, err)) toast.error(getErrorMessage(err)) }
 */
export function applyFieldErrors<T extends FieldValues>(
  form: { setError: UseFormSetError<T> },
  error: unknown,
): boolean {
  if (!hasFieldErrors(error)) return false;
  error.fieldErrors.forEach((fe, index) => {
    form.setError(
      fe.field as Path<T>,
      { type: 'server', message: fe.message },
      { shouldFocus: index === 0 },
    );
  });
  return true;
}
