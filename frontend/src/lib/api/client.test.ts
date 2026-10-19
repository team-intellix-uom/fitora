import { http, HttpResponse } from 'msw';

import { tokenStore } from '@/lib/auth/tokenStore';
import { branchStore } from '@/lib/branch/branchStore';
import { apiUrl } from '@/test/msw/handlers';
import { server } from '@/test/msw/server';

import { apiClient, setAuthFailureHandler } from './client';
import { ApiError } from './errors';

afterEach(() => setAuthFailureHandler(null));

describe('apiClient', () => {
  it('attaches the bearer token and X-Branch-Id header', async () => {
    tokenStore.set('abc');
    branchStore.set('branch-1');
    let seen: Headers | undefined;
    server.use(
      http.get(apiUrl('/echo'), ({ request }) => {
        seen = request.headers;
        return HttpResponse.json({ ok: true });
      }),
    );

    await apiClient.get('/echo');
    expect(seen?.get('authorization')).toBe('Bearer abc');
    expect(seen?.get('x-branch-id')).toBe('branch-1');
  });

  it('refreshes ONCE for concurrent 401s, then retries every request', async () => {
    tokenStore.set('expired');
    let refreshCalls = 0;
    server.use(
      http.post(apiUrl('/auth/refresh'), async () => {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 20));
        return HttpResponse.json({ accessToken: 'fresh' });
      }),
      http.get(apiUrl('/things/:id'), ({ request, params }) =>
        request.headers.get('authorization') === 'Bearer fresh'
          ? HttpResponse.json({ id: params.id })
          : HttpResponse.json({ status: 401, title: 'Unauthorized' }, { status: 401 }),
      ),
    );

    const results = await Promise.all(
      ['1', '2', '3'].map((id) => apiClient.get<{ id: string }>(`/things/${id}`)),
    );

    expect(results.map((r) => r.data.id)).toEqual(['1', '2', '3']);
    expect(refreshCalls).toBe(1);
    expect(tokenStore.get()).toBe('fresh');
  });

  it('logs out when the refresh fails and rejects with ApiError', async () => {
    tokenStore.set('expired');
    const onFailure = vi.fn();
    setAuthFailureHandler(onFailure);
    server.use(
      http.get(apiUrl('/private'), () =>
        HttpResponse.json({ status: 401, title: 'Unauthorized' }, { status: 401 }),
      ),
    );

    await expect(apiClient.get('/private')).rejects.toBeInstanceOf(ApiError);
    expect(onFailure).toHaveBeenCalledOnce();
    expect(tokenStore.get()).toBeNull();
  });

  it('normalises ProblemDetail errors to ApiError', async () => {
    server.use(
      http.post(apiUrl('/members'), () =>
        HttpResponse.json(
          {
            title: 'Validation failed',
            status: 422,
            code: 'VALIDATION_FAILED',
            fieldErrors: [{ field: 'email', message: 'Taken' }],
          },
          { status: 422 },
        ),
      ),
    );

    const error: unknown = await apiClient.post('/members', {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 422, code: 'VALIDATION_FAILED' });
  });
});
