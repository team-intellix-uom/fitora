import { CalendarClock, PauseCircle, PlayCircle, RefreshCw, XCircle } from 'lucide-react';

import { Button, Card, CardBody, CardFooter, CardHeader } from '@/components/ui';
import { formatDate } from '@/lib/utils/date';
import { formatLKR } from '@/lib/utils/format';

import type { MembershipActions } from '../lib/actions';
import { daysBetween, formatDuration } from '../lib/dates';
import type { Membership } from '../types';

import { MembershipStatusBadge } from './MembershipStatusBadge';

export interface MembershipCardProps {
  membership: Membership;
  actions: MembershipActions;
  today: string;
  onRenew: () => void;
  onFreeze: () => void;
  onUnfreeze: () => void;
  onCancel: () => void;
  /** Shown when there is an invoice with a balance. */
  onPay?: () => void;
}

/** "12 days left", "Last day today", "Starts in 5 days", "Ended 3 Oct 2026". */
export function describeTimeLeft(
  m: Pick<Membership, 'status' | 'startDate' | 'endDate' | 'daysLeft' | 'cancelledAt'>,
  today: string,
): string {
  switch (m.status) {
    case 'PENDING': {
      const days = daysBetween(today, m.startDate);
      return days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`;
    }
    case 'ACTIVE':
    case 'FROZEN':
      return m.daysLeft === 0
        ? 'Last day today'
        : `${m.daysLeft} day${m.daysLeft === 1 ? '' : 's'} left`;
    case 'EXPIRED':
      return `Ended ${formatDate(m.endDate)}`;
    case 'CANCELLED':
      return `Cancelled ${formatDate(m.cancelledAt)}`;
  }
}

export function MembershipCard({
  membership: m,
  actions,
  today,
  onRenew,
  onFreeze,
  onUnfreeze,
  onCancel,
  onPay,
}: MembershipCardProps) {
  const freeze = m.currentFreeze;
  const anyAction =
    actions.renew || actions.freeze || actions.unfreeze || actions.cancel || !!onPay;

  return (
    <Card role="region" aria-labelledby={`membership-${m.id}-title`}>
      <CardHeader
        title={<span id={`membership-${m.id}-title`}>{m.plan.name}</span>}
        description={`${m.plan.categoryName} · ${formatDuration(m.plan.durationValue, m.plan.durationUnit)} · sold at ${m.branchName}`}
        actions={<MembershipStatusBadge status={m.status} />}
      />
      <CardBody className="flex flex-col gap-4">
        <p className="text-2xl font-semibold text-carbon-900">{describeTimeLeft(m, today)}</p>

        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[auto_1fr_auto_1fr]">
          <dt className="text-muted">Starts</dt>
          <dd className="text-carbon-900">{formatDate(m.startDate)}</dd>
          <dt className="text-muted">Ends</dt>
          <dd className="text-carbon-900">{formatDate(m.endDate)}</dd>
          <dt className="text-muted">Freeze days used</dt>
          <dd className="text-carbon-900">
            {m.plan.freezeAllowed
              ? `${m.totalFrozenDays} of ${m.plan.maxFreezeDaysPerTerm}`
              : 'Plan does not allow freezing'}
          </dd>
          <dt className="text-muted">Balance due</dt>
          <dd className={m.balanceDue > 0 ? 'font-semibold text-danger' : 'text-carbon-900'}>
            {formatLKR(m.balanceDue)}
          </dd>
          {m.cancelReason && (
            <>
              <dt className="text-muted">Reason</dt>
              <dd className="text-carbon-900 sm:col-span-3">{m.cancelReason}</dd>
            </>
          )}
        </dl>

        {freeze && (
          <p className="flex items-start gap-2 rounded-lg bg-page px-4 py-3 text-sm text-carbon-900">
            <PauseCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
            <span>
              {freeze.startDate > today ? 'Freeze scheduled' : 'Frozen'} from{' '}
              {formatDate(freeze.startDate)} to {formatDate(freeze.endDate)} ({freeze.days} days):{' '}
              {freeze.reason}
            </span>
          </p>
        )}
      </CardBody>

      {anyAction && (
        <CardFooter className="flex flex-wrap gap-2">
          {onPay && <Button onClick={onPay}>Record payment</Button>}
          {actions.renew && (
            <Button
              variant="secondary"
              leftIcon={<RefreshCw aria-hidden="true" className="h-4 w-4" />}
              onClick={onRenew}
            >
              Renew
            </Button>
          )}
          {actions.freeze && (
            <Button
              variant="secondary"
              leftIcon={<CalendarClock aria-hidden="true" className="h-4 w-4" />}
              onClick={onFreeze}
            >
              Freeze
            </Button>
          )}
          {actions.unfreeze && (
            <Button
              variant="secondary"
              leftIcon={<PlayCircle aria-hidden="true" className="h-4 w-4" />}
              onClick={onUnfreeze}
            >
              Unfreeze
            </Button>
          )}
          {actions.cancel && (
            <Button
              variant="tertiary"
              leftIcon={<XCircle aria-hidden="true" className="h-4 w-4" />}
              onClick={onCancel}
              className="sm:ml-auto"
            >
              Cancel membership
            </Button>
          )}
        </CardFooter>
      )}
    </Card>
  );
}
