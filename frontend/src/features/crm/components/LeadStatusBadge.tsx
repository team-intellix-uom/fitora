import { Badge } from '@/components/ui';

import { LEAD_STATUS_BADGE } from '../display';
import type { LeadStatus } from '../types';

export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  const { label, variant } = LEAD_STATUS_BADGE[status];
  return <Badge variant={variant}>{label}</Badge>;
}
