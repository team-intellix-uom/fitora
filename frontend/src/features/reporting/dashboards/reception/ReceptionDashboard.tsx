import { Button, WarningBanner } from '@/components/ui';
import { useBranch } from '@/lib/branch';

import { DashboardLayout } from '../../components/DashboardLayout';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { formatDateLine } from '../../dates';

import { BusyHoursCard } from './BusyHoursCard';
import { ExpiringSoonCard } from './ExpiringSoonCard';
import { FollowUpsDueCard } from './FollowUpsDueCard';
import { useReceptionDashboard } from './receptionData';
import { ReceptionKpis } from './ReceptionKpis';

/** Front desk numbers for the user's own branch (no branch filter). */
export function ReceptionDashboard() {
  const { branches } = useBranch();
  const { filters, data, isPending, isError, refetch } = useReceptionDashboard();
  const { from, to, branchId } = filters;
  const branchName = branches.find((b) => b.id === branchId)?.name;

  const dateLine = [from && to ? formatDateLine(from, to) : undefined, branchName]
    .filter(Boolean)
    .join(' · ');

  return (
    <DashboardLayout
      title="Reception"
      dateLine={dateLine || undefined}
      filters={<DateRangeFilter />}
      kpis={
        isError ? (
          <WarningBanner
            title="Could not load the dashboard"
            action={
              <Button variant="secondary" size="sm" onClick={() => void refetch()}>
                Try again
              </Button>
            }
          >
            Check your connection and try again.
          </WarningBanner>
        ) : (
          <ReceptionKpis data={data} loading={isPending} />
        )
      }
    >
      {!isError && <BusyHoursCard className="md:col-span-2" data={data} loading={isPending} />}
      {!isError && <ExpiringSoonCard data={data} loading={isPending} />}
      <FollowUpsDueCard />
    </DashboardLayout>
  );
}
