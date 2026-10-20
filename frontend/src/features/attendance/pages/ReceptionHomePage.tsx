import { Users } from 'lucide-react';

import { PageHeader } from '@/components/common';
import { useBranch } from '@/lib/branch';
import { formatPercent } from '@/lib/utils/format';

import { useCheckInMutation, useOccupancyQuery } from '../api';
import { CheckInPanel } from '../components/CheckInPanel';
import { KpiCard } from '../components/KpiCard';
import { ExpiringTodayWidget, FollowUpsWidget } from '../components/PlaceholderWidgets';
import { TodayCheckIns } from '../components/TodayCheckIns';

export default function ReceptionHomePage() {
  const { selectedBranch } = useBranch();
  const checkIn = useCheckInMutation();
  const occupancy = useOccupancyQuery();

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
            {checkIn.data && (
              <p role="status" className="text-sm">
                {checkIn.data.allowed ? 'Access granted' : 'Access denied'} ·{' '}
                {checkIn.data.member.fullName}
              </p>
            )}
          </CheckInPanel>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <KpiCard
            label="In the gym now"
            icon={Users}
            isLoading={occupancy.isPending}
            value={occupancy.isError ? '—' : current}
            hint={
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
    </>
  );
}
