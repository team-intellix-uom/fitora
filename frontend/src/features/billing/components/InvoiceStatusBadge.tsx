import { Badge, type BadgeVariant } from '@/components/ui';

import { INVOICE_STATUS_LABEL } from '../labels';
import type { InvoiceStatus } from '../types';

const VARIANT: Record<InvoiceStatus, BadgeVariant> = {
  ISSUED: 'neutral',
  PARTIALLY_PAID: 'pending',
  PAID: 'active',
};

/** Status badge, plus an "Overdue" badge when the invoice is late. */
export function InvoiceStatusBadge({
  status,
  overdue,
}: {
  status: InvoiceStatus;
  overdue: boolean;
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge variant={VARIANT[status]}>{INVOICE_STATUS_LABEL[status]}</Badge>
      {overdue && <Badge variant="expired">Overdue</Badge>}
    </span>
  );
}
