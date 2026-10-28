import { IdCard, RefreshCw } from 'lucide-react';

import { Badge, Button, Card, CardBody, EmptyState, toast } from '@/components/ui';
import { formatDate } from '@/lib/utils/date';

import { MEMBERSHIP_STATUS_DISPLAY } from '../membershipStatus';
import type { MyMembership } from '../types';

export const RENEWAL_REQUESTED_MESSAGE = 'Renewal request sent. Reception will contact you.';

function daysLeftText({ status, daysLeft, endDate }: MyMembership): string {
  if (status === 'EXPIRED') return `Ended on ${formatDate(endDate)}`;
  if (daysLeft === 0) return 'Ends today';
  return daysLeft === 1 ? '1 day left' : `${daysLeft} days left`;
}

function requestRenewal() {
  // TODO(Member 3): call the membership renewal request endpoint once it exists.
  toast.success(RENEWAL_REQUESTED_MESSAGE);
}

export function MembershipStatusCard({ membership }: { membership: MyMembership | null }) {
  if (!membership) {
    return (
      <EmptyState
        icon={IdCard}
        title="No membership yet"
        description="Ask reception to start a membership plan for you."
        action={
          <Button
            leftIcon={<RefreshCw aria-hidden="true" className="h-4 w-4" />}
            onClick={requestRenewal}
          >
            Request renewal
          </Button>
        }
      />
    );
  }

  const { label, variant } = MEMBERSHIP_STATUS_DISPLAY[membership.status];
  return (
    <Card aria-labelledby="membership-heading">
      <CardBody className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Membership</p>
            <h2 id="membership-heading" className="mt-1 text-lg font-semibold text-carbon-900">
              {membership.planName}
            </h2>
          </div>
          <Badge variant={variant}>{label}</Badge>
        </div>

        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-muted">End date</dt>
            <dd className="font-medium text-carbon-900">{formatDate(membership.endDate)}</dd>
          </div>
          <div>
            <dt className="text-muted">Time left</dt>
            <dd className="font-medium text-carbon-900">{daysLeftText(membership)}</dd>
          </div>
        </dl>

        <Button
          className="w-full sm:w-auto sm:self-start"
          variant={membership.status === 'ACTIVE' ? 'secondary' : 'primary'}
          leftIcon={<RefreshCw aria-hidden="true" className="h-4 w-4" />}
          onClick={requestRenewal}
        >
          Request renewal
        </Button>
      </CardBody>
    </Card>
  );
}
