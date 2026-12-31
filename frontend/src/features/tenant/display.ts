import type { BadgeVariant } from '@/components/ui';

import type { PlanCode, TenantHistoryAction, TenantStatus, TenantStatusAction } from './types';

export const TENANT_STATUS_BADGE: Record<TenantStatus, { label: string; variant: BadgeVariant }> = {
  TRIAL: { label: 'Trial', variant: 'pending' },
  ACTIVE: { label: 'Active', variant: 'active' },
  SUSPENDED: { label: 'Suspended', variant: 'expired' },
  CANCELLED: { label: 'Cancelled', variant: 'neutral' },
};

export const PLAN_LABEL: Record<PlanCode, string> = {
  BASIC: 'Basic',
  STANDARD: 'Standard',
  PREMIUM: 'Premium',
};

/** Status changes allowed from each status (docs/api/tenant.md); CANCELLED is final. */
export const ALLOWED_ACTIONS: Record<TenantStatus, readonly TenantStatusAction[]> = {
  TRIAL: ['ACTIVATE', 'SUSPEND', 'CANCEL'],
  ACTIVE: ['SUSPEND', 'CANCEL'],
  SUSPENDED: ['ACTIVATE', 'CANCEL'],
  CANCELLED: [],
};

/** Status-history action labels. */
export const HISTORY_ACTION_LABEL: Record<TenantHistoryAction, string> = {
  REGISTER: 'Registered',
  ACTIVATE: 'Activated',
  SUSPEND: 'Suspended',
  CANCEL: 'Cancelled',
};

const dayFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

/** A plain date ("2026-12-31" → "31 Dec 2026"), never shifted by a time zone. */
export function formatDay(date: string | null): string {
  return date ? dayFmt.format(new Date(`${date}T00:00:00Z`)) : '—';
}
