import { setupServer } from 'msw/node';

import { mockHandlers } from '@/mocks/registry';

import { testHandlers } from './handlers';

/** Same handlers as the browser worker, with test-only handlers taking precedence. */
export const server = setupServer(...testHandlers, ...mockHandlers);
