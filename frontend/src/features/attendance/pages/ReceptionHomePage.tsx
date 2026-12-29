import { Users } from 'lucide-react';
import { useState } from 'react';

import { PageHeader } from '@/components/common';
import { Button, KpiCard, WarningBanner } from '@/components/ui';
import { RecordPaymentDialog } from '@/features/billing';
import {
  BusyHoursCard,
  DateRangeFilter,
  ExpiringSoonCard,
  FollowUpsDueCard,
  RECEPTION_KPI_KEYS,
  ReceptionKpis,
  useReceptionDashboard,
} from '@/features/reporting';
import { isApiError } from '@/lib/api/errors';
import { useBranch } from '@/lib/branch';
import { formatPercent } from '@/lib/utils/format';

import { isAlreadyCheckedInError, useCheckInMutation, useOccupancyQuery } from '../api';
import { CheckInPanel } from '../components/CheckInPanel';
import { CheckInResultCard, type CheckInOutcome } from '../components/CheckInResultCard';
import { TodayCheckIns } from '../components/TodayCheckIns';
import { MEMBER_NOT_FOUND, type MemberSummary } from '../types';

/** Occupancy is shown once, by the live "In the gym now" card, so the KPIs leave it out. */
const HOME_KPI_KEYS = RECEPTION_KPI_KEYS.filter((key) => key !== 'occupancy_now');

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
  const dashboard = useReceptionDashboard();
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
            onCheckIn={(request) => checkIn.mutate(request, { onSuccess: dashboard.refresh })}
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
                  onCheckedOut={dashboard.refresh}
                />
              )}
            </div>
          </CheckInPanel>

          <section aria-labelledby="reception-overview" className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="reception-overview" className="text-section font-semibold text-carbon-900">
                Overview
              </h2>
              <DateRangeFilter />
            </div>
            {dashboard.isError ? (
              <WarningBanner
                title="Could not load the overview"
                action={
                  <Button variant="secondary" size="sm" onClick={() => void dashboard.refetch()}>
                    Try again
                  </Button>
                }
              >
                Check your connection and try again.
              </WarningBanner>
            ) : (
              <>
                <ReceptionKpis
                  data={dashboard.data}
                  loading={dashboard.isPending}
                  keys={HOME_KPI_KEYS}
                  className="xl:grid-cols-2"
                />
                <BusyHoursCard data={dashboard.data} loading={dashboard.isPending} />
              </>
            )}
          </section>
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
          <TodayCheckIns onCheckedOut={dashboard.refresh} />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
            <ExpiringSoonCard data={dashboard.data} loading={dashboard.isPending} />
            <FollowUpsDueCard />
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
