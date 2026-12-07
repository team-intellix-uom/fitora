import type { Role } from '@/lib/auth';

/**
 * Who may use which part of billing (docs/api/billing.md#roles).
 * TODO(contracts): confirm the role matrix with the backend authorisation rules.
 */
export const FINANCE_HOME_ROLES = ['OWNER', 'FINANCE'] as const satisfies readonly Role[];
export const BILLING_ROLES = [
  'OWNER',
  'RECEPTIONIST',
  'FINANCE',
] as const satisfies readonly Role[];
/** Daily collection is open to every billing role (the desk closes the day). */
export const DAILY_COLLECTION_ROLES = BILLING_ROLES;
/** Revenue, outstanding and payment-method reports. */
export const FINANCE_REPORT_ROLES = ['OWNER', 'FINANCE'] as const satisfies readonly Role[];

export const canSeeFinanceReports = (role: Role | undefined): boolean =>
  !!role && (FINANCE_REPORT_ROLES as readonly Role[]).includes(role);
