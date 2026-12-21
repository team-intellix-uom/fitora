import { Users } from 'lucide-react';
import { useState } from 'react';

import { PageHeader } from '@/components/common';
import { KpiCard } from '@/components/ui';
import { RecordPaymentDialog } from '@/features/billing';
import { isApiError } from '@/lib/api/errors';
import { useBranch } from '@/lib/branch';
import { formatPercent } from '@/lib/utils/format';

import { isAlreadyCheckedInError, useCheckInMutation, useOccupancyQuery } from '../api';
import { CheckInPanel } from '../components/CheckInPanel';
import { CheckInResultCard, type CheckInOutcome } from '../components/CheckInResultCard';
import { ExpiringTodayWidget, FollowUpsWidget } from '../components/PlaceholderWidgets';
import { TodayCheckIns } from '../components/TodayCheckIns';
import { MEMBER_NOT_FOUND, type MemberSummary } from '../types';

function toOutcome(checkIn: ReturnType<typeof useCheckInMutation>): CheckInOutcome | null {
  if (checkIn.isSuccess) return { kind: 'result', result: checkIn.data };
  if (!checkIn.isError) return null;
  const error = checkIn.error;
  if (isAlreadyCheckedInError(error)) return { kind: 'alreadyCheckedIn', error };
  if (isApiError(error) && error.code === MEMBER_NOT_FOUND) return { kind: 'notFound' };
  return { kind: 'error', error };
}

export default function ReceptionHomePage() {
  const { selectedBranch } = useBranch();
  const checkIn = useCheckInMutation();
  const occupancy = useOccupancyQuery();
  const [payingMember, setPayingMember] = useState<MemberSummary | null>(null);

  const outcome = toOutcome(checkIn);
  const current = occupancy.data?.current ?? 0;
  const capacity = occupancy.data?.capacity ?? null;

  return (
    <>
      <PageHeader
        title="Reception"
        description={selectedBranch ? `Front desk · ${selectedBranch.name}` : 'Front desk'}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-6">
          <CheckInPanel
            onCheckIn={(request) => checkIn.mutate(request)}
            isChecking={checkIn.isPending}
            resultKey={checkIn.submittedAt}
          >
            {/* Live region: the result is announced without moving focus off the scanner box. */}
            <div aria-live="polite">
              {outcome && (
                <CheckInResultCard
                  key={checkIn.submittedAt}
                  outcome={outcome}
                  onCollectPayment={setPayingMember}
                />
              )}
            </div>
          </CheckInPanel>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <KpiCard
            label="In the gym now"
            icon={Users}
            loading={occupancy.isPending}
            value={occupancy.isError ? '—' : current}
            description={
              capacity
                ? `of ${capacity} capacity (${formatPercent(current / capacity, 0)})`
                : undefined
            }
          />
          <TodayCheckIns />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
            <ExpiringTodayWidget />
            <FollowUpsWidget />
          </div>
        </div>
      </div>

      {payingMember && (
        <RecordPaymentDialog
          open
          memberId={payingMember.id}
          onClose={() => setPayingMember(null)}
          onSuccess={() => setPayingMember(null)}
        />
      )}
    </>
  );
}
