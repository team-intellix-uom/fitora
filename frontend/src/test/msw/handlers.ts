import { http, HttpResponse } from 'msw';

import { apiUrl } from '@/mocks/db';

export { apiUrl };

/**
 * Test-only handlers, checked before the shared mock registry
 * (src/mocks/registry.ts). Override per test with server.use(...).
 */
export const testHandlers = [
  // No backend session in tests by default → session restore ends logged out.
  http.post(apiUrl('/auth/refresh'), () =>
    HttpResponse.json(
      { title: 'Unauthorized', status: 401, code: 'AUTH_REFRESH_INVALID' },
      { status: 401 },
    ),
  ),
];
