import { Badge } from '@/components/ui';

import { TENANT_STATUS_BADGE } from '../display';
import type { TenantStatus } from '../types';

export function TenantStatusBadge({ status }: { status: TenantStatus }) {
  const { label, variant } = TENANT_STATUS_BADGE[status];
  return <Badge variant={variant}>{label}</Badge>;
}
