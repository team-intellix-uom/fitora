import { toAuthUser, type AuthUser } from './authApi';
import { ROLES, ROLE_LABEL, isRole, type Role } from './roles';

/**
 * DEV-ONLY mock login so layouts can be exercised before backend auth exists.
 * Enabled only when running the dev server AND VITE_MOCK_AUTH=true; it is
 * compiled out of production builds because import.meta.env.DEV is false there.
 */
export const MOCK_AUTH_ENABLED = import.meta.env.DEV && import.meta.env.VITE_MOCK_AUTH === 'true';

export const MOCK_ACCESS_TOKEN = 'mock-access-token';

// Only the chosen ROLE is persisted (not a token) so a dev reload keeps you signed in.
const STORAGE_KEY = 'fitora.mockRole';

export function createMockUser(role: Role): AuthUser {
  const isPlatform = role === 'SUPER_ADMIN';
  return toAuthUser({
    id: `00000000-0000-0000-0000-00000000000${ROLES.indexOf(role) + 1}`,
    fullName: `Demo ${ROLE_LABEL[role]}`,
    email: `${role.toLowerCase()}@demo.fitora.lk`,
    role,
    tenantId: isPlatform ? null : '00000000-0000-0000-0000-0000000000aa',
    tenantName: isPlatform ? null : 'Demo Gym',
    branchIds: role === 'OWNER' || isPlatform ? [] : ['00000000-0000-0000-0000-0000000000b1'],
    memberId: role === 'MEMBER' ? '00000000-0000-0000-0000-0000000000c1' : null,
    emailVerified: true,
  });
}

export function readMockRole(): Role | null {
  try {
    const value = window.sessionStorage.getItem(STORAGE_KEY);
    return isRole(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeMockRole(role: Role | null): void {
  try {
    if (role) window.sessionStorage.setItem(STORAGE_KEY, role);
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage unavailable (private mode etc.) — mock session just won't survive reload
  }
}
