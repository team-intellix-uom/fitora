import { Badge } from '@/components/ui';

import { MEMBERSHIP_STATUS_DISPLAY } from '../labels';
import type { MembershipStatus } from '../types';

export interface MembershipStatusBadgeProps {
  status: MembershipStatus;
  className?: string;
}

/** Membership status as a Badge (docs/api/memberships.md#status). */
export function MembershipStatusBadge({ status, className }: MembershipStatusBadgeProps) {
  const { label, variant } = MEMBERSHIP_STATUS_DISPLAY[status];
  return (
    <Badge variant={variant} className={className}>
      {label}
    </Badge>
  );
}
