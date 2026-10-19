export const ROLES = [
  'SUPER_ADMIN',
  'OWNER',
  'RECEPTIONIST',
  'TRAINER',
  'FINANCE',
  'MEMBER',
] as const;

export type Role = (typeof ROLES)[number];

/** Roles that use the gym staff app (/app/*). */
export const STAFF_ROLES = [
  'OWNER',
  'RECEPTIONIST',
  'TRAINER',
  'FINANCE',
] as const satisfies readonly Role[];

/** Where each role lands after login or when visiting "/". */
export const ROLE_HOME: Record<Role, string> = {
  SUPER_ADMIN: '/platform',
  OWNER: '/app/dashboard',
  RECEPTIONIST: '/app/reception',
  FINANCE: '/app/finance',
  TRAINER: '/app/trainer',
  MEMBER: '/portal',
};

export const ROLE_LABEL: Record<Role, string> = {
  SUPER_ADMIN: 'Super admin',
  OWNER: 'Owner',
  RECEPTIONIST: 'Receptionist',
  TRAINER: 'Trainer',
  FINANCE: 'Finance',
  MEMBER: 'Member',
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}
