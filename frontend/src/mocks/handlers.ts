import { http, HttpResponse } from 'msw';

import { apiUrl } from './db';

/** Handlers that belong to no feature. Feature handlers live in src/features/<module>/mocks.ts. */
export const coreHandlers = [
  http.get(apiUrl('/health'), () => HttpResponse.json({ status: 'UP' })),
];
