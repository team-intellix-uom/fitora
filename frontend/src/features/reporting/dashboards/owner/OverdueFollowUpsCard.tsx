import { PhoneCall } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import { leadPath, useFollowUpQueueQuery, type FollowUpQueueItem } from '@/features/crm';
import type { UUID } from '@/lib/api/types';
import { formatDateTime } from '@/lib/utils/date';

import { OwnerListCard, type OwnerListItem } from './OwnerListCard';

/** Rows shown; the rest are on the Leads page. */
export const OVERDUE_FOLLOW_UPS_SHOWN = 5;

const CHANNEL_LABEL: Record<FollowUpQueueItem['channel'], string> = {
  CALL: 'Call',
  WHATSAPP: 'WhatsApp',
  SMS: 'SMS',
  EMAIL: 'Email',
  VISIT: 'Visit',
  OTHER: 'Other',
};

function toItem(f: FollowUpQueueItem): OwnerListItem {
  return {
    id: f.id,
    title: f.lead.fullName,
    detail: `${f.lead.phone} · ${CHANNEL_LABEL[f.channel]} · Due ${formatDateTime(f.dueAt)}`,
    to: leadPath(f.lead.id),
  };
}

interface OverdueFollowUpsCardProps {
  /** The dashboard's branch filter; undefined = all branches. */
  branchId?: UUID;
  className?: string;
}

/**
 * Scheduled lead follow-ups that are past due, oldest first (GET /leads/followups?due=OVERDUE).
 * A "now" list: the dashboard's date range does not apply, its branch filter does.
 */
export function OverdueFollowUpsCard({ branchId, className }: OverdueFollowUpsCardProps) {
  const { data, isPending, isError, refetch } = useFollowUpQueueQuery({
    due: 'OVERDUE',
    size: OVERDUE_FOLLOW_UPS_SHOWN,
    // Without branchId the endpoint uses X-Branch-Id (one branch), not "all branches".
    branchId: branchId ?? 'ALL',
  });

  return (
    <OwnerListCard
      title="Overdue follow-ups"
      icon={PhoneCall}
      items={data?.content.map(toItem) ?? []}
      isLoading={isPending}
      error={
        isError
          ? { message: 'Could not load follow-ups', onRetry: () => void refetch() }
          : undefined
      }
      emptyTitle="No overdue follow-ups"
      emptyMessage="Every scheduled lead follow-up is on time."
      action={{ label: 'View leads', to: ROUTES.app.leads }}
      className={className}
    />
  );
}
