import type { Role } from '@/lib/auth';

/**
 * Who may use which part of classes (docs/api/classes.md#roles).
 * TODO(contracts): confirm the role matrix with the backend authorisation rules.
 */
export const CLASSES_ROLES = [
  'OWNER',
  'RECEPTIONIST',
  'TRAINER',
] as const satisfies readonly Role[];
/** Create/edit rooms and class types. */
export const CLASS_SETTINGS_ROLES = ['OWNER'] as const satisfies readonly Role[];
/** Book a member, cancel a booking. */
export const CLASS_BOOKING_ROLES = ['OWNER', 'RECEPTIONIST'] as const satisfies readonly Role[];
/** Mark attended / no-show. */
export const CLASS_ATTENDANCE_ROLES = CLASSES_ROLES;
/** Create schedules and cancel a class. */
export const CLASS_SCHEDULE_ROLES = ['OWNER'] as const satisfies readonly Role[];

export const canUse = (role: Role | undefined, roles: readonly Role[]): boolean =>
  !!role && roles.includes(role);
