import { configure } from '@testing-library/react';

import type { AuthUser, Role } from '@/lib/auth';
import { tokenStore } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';

/**
 * Test helper: act as the mock account of `role` (the members mocks behind
 * GET /members read the caller from this token). Pass the result as `user` to
 * renderApp/renderWithProviders.
 */
export function signInAs(role: Role): AuthUser {
  const user = createMockUser(role);
  tokenStore.set(`mock.${user.id}`);
  return user;
}

/**
 * Billing page tests lazy-load whole routes; under a full parallel `npm test` the
 * first render can take longer than Testing Library's 1 s default. Call once at
 * the top of a test file.
 */
export function allowSlowRenders(): void {
  configure({ asyncUtilTimeout: 5_000 });
}

/** jsdom has no ResizeObserver; Recharts' ResponsiveContainer needs one. Call per test file. */
export function stubResizeObserver(): void {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
}
