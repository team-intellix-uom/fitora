import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';

import {
  ApiError,
  applyFieldErrors,
  getErrorMessage,
  NETWORK_ERROR_CODE,
  TIMEOUT_ERROR_CODE,
  toApiError,
} from './errors';

function axiosErrorWithResponse(status: number, data: unknown, statusText = ''): AxiosError {
  const config = { headers: new AxiosHeaders() };
  const response = { status, statusText, data, headers: {}, config } as AxiosResponse;
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, {}, response);
}

describe('toApiError', () => {
  it('parses an RFC 7807 ProblemDetail with field errors', () => {
    const error = toApiError(
      axiosErrorWithResponse(422, {
        type: 'about:blank',
        title: 'Validation failed',
        status: 422,
        code: 'VALIDATION_FAILED',
        detail: 'One or more fields are invalid',
        fieldErrors: [
          { field: 'email', message: 'must be a well-formed email address' },
          { field: 'phone', message: 'is required', code: 'NotBlank' },
          { nonsense: true },
        ],
      }),
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      code: 'VALIDATION_FAILED',
      title: 'Validation failed',
      detail: 'One or more fields are invalid',
    });
    expect(error.fieldErrors).toEqual([
      { field: 'email', message: 'must be a well-formed email address' },
      { field: 'phone', message: 'is required', code: 'NotBlank' },
    ]);
    expect(error.isClientError).toBe(true);
    expect(getErrorMessage(error)).toBe('One or more fields are invalid');
  });

  it('falls back to HTTP status when the body is not a ProblemDetail', () => {
    const error = toApiError(
      axiosErrorWithResponse(502, '<html>Bad gateway</html>', 'Bad Gateway'),
    );
    expect(error).toMatchObject({ status: 502, code: 'HTTP_502', title: 'Bad Gateway' });
    expect(error.fieldErrors).toEqual([]);
    expect(error.isClientError).toBe(false);
  });

  it('defaults the code from the status when ProblemDetail has none', () => {
    const error = toApiError(axiosErrorWithResponse(404, { title: 'Not Found', status: 404 }));
    expect(error).toMatchObject({ status: 404, code: 'HTTP_404', title: 'Not Found' });
  });

  it('maps a request with no response to a network error', () => {
    const error = toApiError(new AxiosError('Network Error', 'ERR_NETWORK'));
    expect(error).toMatchObject({ status: 0, code: NETWORK_ERROR_CODE });
  });

  it('maps a timeout', () => {
    const error = toApiError(new AxiosError('timeout of 15000ms exceeded', 'ECONNABORTED'));
    expect(error).toMatchObject({ status: 0, code: TIMEOUT_ERROR_CODE });
  });

  it('wraps unknown errors and passes ApiErrors through untouched', () => {
    expect(toApiError(new Error('boom'))).toMatchObject({ code: 'UNKNOWN', detail: 'boom' });
    const original = new ApiError({ status: 409, code: 'CONFLICT', title: 'Conflict' });
    expect(toApiError(original)).toBe(original);
  });
});

describe('applyFieldErrors', () => {
  it('sets each server field error on the form and focuses the first', () => {
    const setError = vi.fn();
    const error = new ApiError({
      status: 422,
      code: 'VALIDATION_FAILED',
      title: 'Validation failed',
      fieldErrors: [
        { field: 'email', message: 'Taken' },
        { field: 'address.city', message: 'Required' },
      ],
    });

    expect(applyFieldErrors({ setError }, error)).toBe(true);
    expect(setError).toHaveBeenNthCalledWith(
      1,
      'email',
      { type: 'server', message: 'Taken' },
      { shouldFocus: true },
    );
    expect(setError).toHaveBeenNthCalledWith(
      2,
      'address.city',
      { type: 'server', message: 'Required' },
      { shouldFocus: false },
    );
  });

  it('returns false and does nothing when there are no field errors', () => {
    const setError = vi.fn();
    const error = new ApiError({ status: 500, code: 'HTTP_500', title: 'Server error' });
    expect(applyFieldErrors({ setError }, error)).toBe(false);
    expect(applyFieldErrors({ setError }, new Error('x'))).toBe(false);
    expect(setError).not.toHaveBeenCalled();
  });
});
