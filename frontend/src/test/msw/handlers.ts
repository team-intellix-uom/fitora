import { http, HttpResponse } from 'msw';

/** Matches any origin so it works with the relative dev baseURL and absolute prod URLs. */
export const apiUrl = (path: string) => `*/api/v1${path}`;

/** Default happy-path handlers. Override per test with server.use(...). */
export const handlers = [
  http.get(apiUrl('/health'), () => HttpResponse.json({ status: 'UP' })),

  // No backend session in tests by default → session restore ends logged out.
  http.post(apiUrl('/auth/refresh'), () =>
    HttpResponse.json(
      { title: 'Unauthorized', status: 401, code: 'AUTH_REFRESH_INVALID' },
      { status: 401 },
    ),
  ),
];
