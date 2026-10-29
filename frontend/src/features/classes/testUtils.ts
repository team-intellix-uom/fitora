import { configure } from '@testing-library/react';

import type { AuthUser, Role } from '@/lib/auth';
import { tokenStore } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';

/**
 * Test helper: act as the mock account of `role` (the classes and members mocks
 * read the caller's tenant from this token). Pass the result as `user` to
 * renderApp/renderWithProviders.
 */
export function signInAs(role: Role): AuthUser {
  const user = createMockUser(role);
  tokenStore.set(`mock.${user.id}`);
  return user;
}

/**
 * Classes page tests lazy-load whole routes; under a full parallel `npm test` the
 * first render can take longer than Testing Library's 1 s default. Call once at
 * the top of a test file.
 */
export function allowSlowRenders(): void {
  configure({ asyncUtilTimeout: 5_000 });
}
