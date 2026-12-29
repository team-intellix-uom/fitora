import { CircleAlert, CircleCheck, CircleX, CreditCard, LogOut, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { Badge, Button, buttonVariants, WarningBanner } from '@/components/ui';
import { getErrorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/utils/cn';
import { formatDate } from '@/lib/utils/date';

import {
  alreadyCheckedInMessage,
  describeAccess,
  MEMBER_NOT_FOUND_MESSAGE,
  MEMBER_NOT_FOUND_TITLE,
} from '../accessDisplay';
import { useCheckOutMutation, type AlreadyCheckedInError } from '../api';
import type { CheckInResult, MemberSummary } from '../types';

import { MemberAvatar } from './MemberAvatar';

export type CheckInOutcome =
  | { kind: 'result'; result: CheckInResult }
  | { kind: 'alreadyCheckedIn'; error: AlreadyCheckedInError }
  | { kind: 'notFound' }
  | { kind: 'error'; error: unknown };

/** Member 3's sell flow, pre-filled with the member. */
export const renewPath = (memberId: string) =>
  `${ROUTES.app.memberships}/sell?memberId=${encodeURIComponent(memberId)}`;

type Tone = 'granted' | 'denied' | 'warning';

const TONE = {
  granted: { box: 'border-success bg-success-subtle', text: 'text-success', icon: CircleCheck },
  denied: { box: 'border-danger bg-danger-subtle', text: 'text-danger', icon: CircleX },
  warning: { box: 'border-warning bg-warning-subtle', text: 'text-warning', icon: CircleAlert },
} as const;

function Frame({
  tone,
  title,
  message,
  member,
  children,
}: {
  tone: Tone;
  title: string;
  message: string;
  member?: MemberSummary;
  children?: ReactNode;
}) {
  const { box, text, icon: Icon } = TONE[tone];
  return (
    <section
      aria-label="Check-in result"
      className={cn('flex flex-col gap-4 rounded-xl border-2 p-5', box)}
    >
      <div className="flex items-start gap-3">
        <Icon aria-hidden="true" className={cn('h-8 w-8 shrink-0', text)} />
        <div className="min-w-0">
          <h3 className={cn('text-xl font-semibold', text)}>{title}</h3>
          <p className="mt-0.5 text-base font-medium text-carbon-900">{message}</p>
        </div>
      </div>
      {member && (
        <div className="flex items-center gap-4 rounded-lg bg-surface p-3">
          <MemberAvatar member={member} size="lg" />
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold text-carbon-900">{member.fullName}</p>
            <p className="text-sm text-muted">{member.memberNumber}</p>
          </div>
        </div>
      )}
      {children}
    </section>
  );
}

function ResultView({
  result,
  onCollectPayment,
}: {
  result: CheckInResult;
  onCollectPayment: (member: MemberSummary) => void;
}) {
  const display = describeAccess(result);
  const m = result.membership;

  return (
    <Frame
      tone={display.tone}
      title={display.title}
      message={display.message}
      member={result.member}
    >
      <div>
        <Badge variant={display.tone === 'granted' ? 'active' : 'expired'}>
          {display.tone === 'granted' ? 'Granted' : 'Denied'}
        </Badge>
      </div>

      {m && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted">Plan</dt>
            <dd className="font-medium text-carbon-900">{m.planName}</dd>
          </div>
          <div>
            <dt className="text-muted">Ends</dt>
            <dd className="font-medium text-carbon-900">{formatDate(`${m.endDate}T12:00:00Z`)}</dd>
          </div>
          {display.tone === 'granted' && (
            <div>
              <dt className="text-muted">Days left</dt>
              <dd className="font-medium text-carbon-900">{m.daysLeft}</dd>
            </div>
          )}
        </dl>
      )}

      {result.hasHealthWarnings && (
        <WarningBanner title="Health warning on file">
          Check the member profile before training starts.
        </WarningBanner>
      )}

      {(display.canRenew || display.canCollectPayment) && (
        <div className="flex flex-wrap gap-2">
          {display.canRenew && (
            <Link
              to={renewPath(result.member.id)}
              className={buttonVariants({ variant: 'primary', size: 'lg' })}
            >
              <RefreshCw aria-hidden="true" className="h-5 w-5" />
              Renew
            </Link>
          )}
          {display.canCollectPayment && (
            <Button
              variant="secondary"
              size="lg"
              leftIcon={<CreditCard aria-hidden="true" className="h-5 w-5" />}
              onClick={() => onCollectPayment(result.member)}
            >
              Collect payment
            </Button>
          )}
        </div>
      )}
    </Frame>
  );
}

function AlreadyCheckedInView({
  error,
  onCheckedOut,
}: {
  error: AlreadyCheckedInError;
  onCheckedOut?: () => void;
}) {
  const checkOut = useCheckOutMutation();
  const done = checkOut.isSuccess;
  return (
    <Frame
      tone="warning"
      title="Already checked in"
      message={done ? 'Checked out now' : alreadyCheckedInMessage(error.checkedInAt)}
      member={error.member}
    >
      {!done && (
        <div>
          <Button
            variant="secondary"
            size="lg"
            loading={checkOut.isPending}
            leftIcon={<LogOut aria-hidden="true" className="h-5 w-5" />}
            onClick={() => checkOut.mutate(error.visitId, { onSuccess: onCheckedOut })}
          >
            Check out
          </Button>
        </div>
      )}
    </Frame>
  );
}

interface CheckInResultCardProps {
  outcome: CheckInOutcome;
  onCollectPayment: (member: MemberSummary) => void;
  onCheckedOut?: () => void;
}

export function CheckInResultCard({
  outcome,
  onCollectPayment,
  onCheckedOut,
}: CheckInResultCardProps) {
  switch (outcome.kind) {
    case 'result':
      return <ResultView result={outcome.result} onCollectPayment={onCollectPayment} />;
    case 'alreadyCheckedIn':
      return <AlreadyCheckedInView error={outcome.error} onCheckedOut={onCheckedOut} />;
    case 'notFound':
      return (
        <Frame tone="denied" title={MEMBER_NOT_FOUND_TITLE} message={MEMBER_NOT_FOUND_MESSAGE} />
      );
    case 'error':
      return (
        <Frame tone="denied" title="Check-in failed" message={getErrorMessage(outcome.error)} />
      );
  }
}
