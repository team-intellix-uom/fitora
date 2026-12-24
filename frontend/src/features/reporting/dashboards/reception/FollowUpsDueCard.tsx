import { ROUTES } from '@/app/router/routes';
import { Button, WarningBanner } from '@/components/ui';
import { leadPath, useFollowUpQueueQuery, type FollowUpQueueItem } from '@/features/crm';
import { formatDateTime } from '@/lib/utils/date';
import { formatNumber } from '@/lib/utils/format';

import { ListCard, type ListCardItem } from '../../components/ListCard';

/** Rows shown; the rest are on the Leads page. */
export const FOLLOW_UPS_SHOWN = 5;

/** The Leads page filtered to follow-ups due today (overdue included). */
export const FOLLOW_UPS_DUE_PATH = `${ROUTES.app.leads}?followUp=DUE`;

const CHANNEL_LABEL: Record<FollowUpQueueItem['channel'], string> = {
  CALL: 'Call',
  WHATSAPP: 'WhatsApp',
  SMS: 'SMS',
  EMAIL: 'Email',
  VISIT: 'Visit',
  OTHER: 'Other',
};

function toItem(f: FollowUpQueueItem): ListCardItem {
  return {
    id: f.id,
    primary: f.lead.fullName,
    secondary: `${f.lead.phone} · ${CHANNEL_LABEL[f.channel]} · Due ${formatDateTime(f.dueAt)}`,
    to: leadPath(f.lead.id),
  };
}

interface FollowUpsDueCardProps {
  className?: string;
}

/**
 * Lead follow-ups due before tomorrow, overdue first (GET /leads/followups?due=DUE).
 * The CRM queue uses X-Branch-Id, so a receptionist sees their own branch.
 */
export function FollowUpsDueCard({ className }: FollowUpsDueCardProps) {
  const { data, isPending, isError, refetch } = useFollowUpQueueQuery({
    due: 'DUE',
    size: FOLLOW_UPS_SHOWN,
  });
  const action = { label: 'View all', to: FOLLOW_UPS_DUE_PATH };

  if (isError) {
    return (
      <WarningBanner
        className={className}
        title="Could not load follow-ups"
        action={
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            Try again
          </Button>
        }
      />
    );
  }

  return (
    <ListCard
      className={className}
      title="Follow-ups due"
      subtitle={data ? `${formatNumber(data.totalElements)} due today` : undefined}
      items={data?.content.map(toItem)}
      loading={isPending}
      emptyMessage="No lead follow-ups due today."
      action={action}
    />
  );
}
