import type { Role } from '@/lib/auth';

/** Role matrix from docs/api/members.md ("Roles"). FINANCE has no access. */
export const MEMBERS_ROLES = [
  'OWNER',
  'RECEPTIONIST',
  'TRAINER',
] as const satisfies readonly Role[];

/** Register, edit, archive and the rest; TRAINER is read-only (assigned members only). */
export const MEMBER_MANAGER_ROLES = ['OWNER', 'RECEPTIONIST'] as const satisfies readonly Role[];

export const canManageMembers = (role: Role | undefined): boolean =>
  !!role && (MEMBER_MANAGER_ROLES as readonly Role[]).includes(role);

/** Erasing personal data can't be undone: OWNER only. */
export const canEraseMembers = (role: Role | undefined): boolean => role === 'OWNER';
