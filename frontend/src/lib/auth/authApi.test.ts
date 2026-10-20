import { http, HttpResponse } from 'msw';

import { setAuthFailureHandler } from '@/lib/api/client';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

import { AuthApiError, loginRequest } from './authApi';

afterEach(() => setAuthFailureHandler(null));

describe('loginRequest', () => {
  it('keeps the lockedUntil extension of ACCOUNT_LOCKED', async () => {
    server.use(
      http.post(apiUrl('/auth/login'), () =>
        HttpResponse.json(
          {
            status: 423,
            title: 'Account locked',
            code: 'ACCOUNT_LOCKED',
            lockedUntil: '2026-10-19T09:00:00Z',
          },
          { status: 423 },
        ),
      ),
    );

    const error: unknown = await loginRequest({ email: 'a@b.lk', password: 'x' }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(AuthApiError);
    expect(error).toMatchObject({
      status: 423,
      code: 'ACCOUNT_LOCKED',
      lockedUntil: '2026-10-19T09:00:00Z',
    });
  });

  it('does not try a token refresh when the credentials are wrong', async () => {
    let refreshCalls = 0;
    const onFailure = vi.fn();
    setAuthFailureHandler(onFailure);
    server.use(
      http.post(apiUrl('/auth/refresh'), () => {
        refreshCalls += 1;
        return HttpResponse.json({}, { status: 401 });
      }),
      http.post(apiUrl('/auth/login'), () =>
        HttpResponse.json(
          { status: 401, title: 'Invalid credentials', code: 'INVALID_CREDENTIALS' },
          { status: 401 },
        ),
      ),
    );

    await expect(loginRequest({ email: 'a@b.lk', password: 'x' })).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(refreshCalls).toBe(0);
    expect(onFailure).not.toHaveBeenCalled();
  });
});
