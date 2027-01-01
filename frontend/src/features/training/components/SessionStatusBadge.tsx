import { Badge, type BadgeVariant } from '@/components/ui';

import { SESSION_STATUS_LABEL } from '../labels';
import type { PtSessionStatus } from '../types';

const VARIANT: Record<PtSessionStatus, BadgeVariant> = {
  BOOKED: 'pending',
  COMPLETED: 'active',
  CANCELLED: 'neutral',
  LATE_CANCELLED: 'expired',
  NO_SHOW: 'expired',
};

export function SessionStatusBadge({ status }: { status: PtSessionStatus }) {
  return <Badge variant={VARIANT[status]}>{SESSION_STATUS_LABEL[status]}</Badge>;
}
