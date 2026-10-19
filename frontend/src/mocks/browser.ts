import { setupWorker } from 'msw/browser';

import { isMockApiEnabled } from './enabled';
import { mockHandlers } from './registry';

/**
 * Start the MSW service worker (dev + VITE_USE_MOCKS=true only). Requests
 * without a mock fall through to the Vite proxy and the real backend.
 */
export async function startMockWorker(): Promise<void> {
  if (!isMockApiEnabled()) return;
  await setupWorker(...mockHandlers).start({ onUnhandledRequest: 'bypass' });
}
