import { mockHandlers } from '@/mocks/registry';

/** Every endpoint in docs/api/auth.md, as MSW handler headers. */
const DOCUMENTED_ENDPOINTS = [
  'POST */api/v1/auth/login',
  'POST */api/v1/auth/refresh',
  'POST */api/v1/auth/logout',
  'POST */api/v1/auth/logout-all',
  'GET */api/v1/auth/me',
  'POST */api/v1/auth/forgot-password',
  'POST */api/v1/auth/reset-password',
  'GET */api/v1/auth/verify-email',
  'POST */api/v1/auth/resend-verification',
  'POST */api/v1/auth/accept-invitation',
  'POST */api/v1/auth/change-password',
  'GET */api/v1/auth/sessions',
  'DELETE */api/v1/auth/sessions/:id',
  'GET */api/v1/auth/login-history',
  'GET */api/v1/users',
  'POST */api/v1/users/invite',
  'PUT */api/v1/users/:id',
  'POST */api/v1/users/:id/activate',
  'POST */api/v1/users/:id/deactivate',
  'POST */api/v1/users/:id/resend-invitation',
  'GET */api/v1/users/:id/login-history',
  'GET */api/v1/audit-logs',
];

/** POST /auth/login as the browser would send it; resolves to status + JSON body. */
async function login(body: { tenantSlug?: string; email: string; password: string }) {
  const response = await fetch('http://localhost/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

describe('auth mock API (docs/api/auth.md)', () => {
  it('registers auth/login in the handler list the browser worker starts with', () => {
    const headers = mockHandlers.map((handler) => handler.info.header);
    expect(headers).toContain('POST */api/v1/auth/login');
  });

  it('mocks every documented auth endpoint in the browser handler list', () => {
    const headers = mockHandlers.map((handler) => handler.info.header);
    expect(headers).toEqual(expect.arrayContaining(DOCUMENTED_ENDPOINTS));
  });

  it('answers the special test accounts with their error codes', async () => {
    const attempt = (email: string) => login({ tenantSlug: 'any-gym', email, password: 'x' });

    const locked = await attempt('locked@test.lk');
    expect(locked).toMatchObject({ status: 423, body: { code: 'ACCOUNT_LOCKED' } });
    expect(Date.parse(String(locked.body.lockedUntil))).toBeGreaterThan(Date.now());
    await expect(attempt('disabled@test.lk')).resolves.toMatchObject({
      status: 403,
      body: { code: 'ACCOUNT_DISABLED' },
    });
    await expect(attempt('suspended@test.lk')).resolves.toMatchObject({
      status: 403,
      body: { code: 'TENANT_NOT_OPERATIONAL' },
    });
  });

  it('signs any other email in with the mock password', async () => {
    const gym = await login({
      tenantSlug: 'some-gym',
      email: 'Someone@Example.com',
      password: 'Password1',
    });
    expect(gym).toMatchObject({
      status: 200,
      body: { user: { email: 'someone@example.com', role: 'OWNER' } },
    });

    const platform = await login({ email: 'ops@example.com', password: 'Password1' });
    expect(platform).toMatchObject({
      status: 200,
      body: { user: { email: 'ops@example.com', role: 'SUPER_ADMIN' } },
    });
  });

  it('rejects a wrong password as invalid credentials', async () => {
    await expect(
      login({ tenantSlug: 'some-gym', email: 'someone@example.com', password: 'Password2' }),
    ).resolves.toMatchObject({ status: 401, body: { code: 'INVALID_CREDENTIALS' } });
    await expect(
      login({ tenantSlug: 'atlas-fitness', email: 'owner@atlasfitness.lk', password: 'nope' }),
    ).resolves.toMatchObject({ status: 401, body: { code: 'INVALID_CREDENTIALS' } });
  });
});
