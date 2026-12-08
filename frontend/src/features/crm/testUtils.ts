import type { AuthUser, Role } from '@/lib/auth';
import { tokenStore } from '@/lib/auth';
import { createMockUser } from '@/lib/auth/mockAuth';

/** Test helper: act as the mock account of `role` (the CRM mocks read the caller from the token). */
export function signInAs(role: Role): AuthUser {
  const user = createMockUser(role);
  tokenStore.set(`mock.${user.id}`);
  return user;
}
