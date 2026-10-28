import type { BadgeVariant } from '@/components/ui';

import type { MembershipStatus } from './types';

/** Status in words + Badge colour; the label always carries the meaning. */
export const MEMBERSHIP_STATUS_DISPLAY: Record<
  MembershipStatus,
  { label: string; variant: BadgeVariant }
> = {
  ACTIVE: { label: 'Active', variant: 'active' },
  EXPIRING: { label: 'Expiring soon', variant: 'pending' },
  EXPIRED: { label: 'Expired', variant: 'expired' },
  FROZEN: { label: 'Frozen', variant: 'neutral' },
};
