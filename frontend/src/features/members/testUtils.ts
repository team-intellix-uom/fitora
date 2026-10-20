import type { AuthUser, Role } from '@/lib/auth';
import { tokenStore } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';

/**
 * Test helper: act as the mock account of `role` (the members mocks read the
 * caller from this token, like the auth mocks' mockSignIn). Pass the result as
 * `user` to renderApp/renderWithProviders.
 */
export function signInAs(role: Role): AuthUser {
  const user = createMockUser(role);
  tokenStore.set(`mock.${user.id}`);
  return user;
}
