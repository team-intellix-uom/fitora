import type { BadgeVariant } from '@/components/ui';

import type { PlanCode, TenantStatus, TenantStatusAction } from './types';

export const TENANT_STATUS_BADGE: Record<TenantStatus, { label: string; variant: BadgeVariant }> = {
  ACTIVE: { label: 'Active', variant: 'active' },
  TRIAL: { label: 'Trial', variant: 'pending' },
  SUSPENDED: { label: 'Suspended', variant: 'expired' },
  CANCELLED: { label: 'Cancelled', variant: 'neutral' },
};

export const PLAN_LABEL: Record<PlanCode, string> = {
  BASIC: 'Basic',
  STANDARD: 'Standard',
  PREMIUM: 'Premium',
};

export const PLAN_DESCRIPTION: Record<PlanCode, string> = {
  BASIC: '1 branch, core features',
  STANDARD: 'Up to 3 branches',
  PREMIUM: 'Unlimited branches',
};

/** Allowed status actions per status (docs/api/tenant.md, transition table). */
export const STATUS_ACTIONS: Record<TenantStatus, TenantStatusAction[]> = {
  TRIAL: ['ACTIVATE', 'SUSPEND', 'CANCEL'],
  ACTIVE: ['SUSPEND', 'CANCEL'],
  SUSPENDED: ['ACTIVATE', 'CANCEL'],
  CANCELLED: [],
};

export const STATUS_ACTION_COPY: Record<
  TenantStatusAction,
  { label: string; title: string; description: string; done: string; destructive: boolean }
> = {
  ACTIVATE: {
    label: 'Activate',
    title: 'Activate this gym?',
    description: 'Staff and members can sign in again, and the subscription becomes active.',
    done: 'Gym activated',
    destructive: false,
  },
  SUSPEND: {
    label: 'Suspend',
    title: 'Suspend this gym?',
    description: 'Nobody from this gym can sign in until it is activated again. Data is kept.',
    done: 'Gym suspended',
    destructive: true,
  },
  CANCEL: {
    label: 'Cancel subscription',
    title: 'Cancel this gym?',
    description: 'Cancelling is final: the gym cannot be activated again. Data is kept.',
    done: 'Gym cancelled',
    destructive: true,
  },
};

export const needsReason = (action: TenantStatusAction) => action !== 'ACTIVATE';

/** "Iron Temple Gym" -> "iron-temple-gym" */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
}
