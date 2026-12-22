import { AlertTriangle, BarChart3, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';

import { ROUTES } from '@/app/router/routes';
import { Button, buttonVariants, EmptyState } from '@/components/ui';
import { useBranch } from '@/lib/branch';
import { cn } from '@/lib/utils/cn';
import { APP_TIME_ZONE } from '@/lib/utils/date';

import { useDashboard } from '../../api';
import { BranchFilter } from '../../components/BranchFilter';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { useDashboardFilters } from '../../useDashboardFilters';

import { OwnerCharts } from './OwnerCharts';
import { OwnerKpiRow, OwnerKpiRowSkeleton } from './OwnerKpiRow';
import { OwnerLists, UpcomingSessionsCard } from './OwnerLists';

/** Charts and lists: wide cards span 2 of 3 columns on desktop (Figma). */
const SECTION_GRID = 'grid grid-cols-1 gap-4 lg:grid-cols-3';

/** "Tuesday, 27 October 2026" in Asia/Colombo. */
const longDateFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** The owner's dashboard: filters, KPIs, charts and lists for one range and branch. */
export function OwnerDashboard() {
  const { filters } = useDashboardFilters();
  const { data, isPending, isError, isPlaceholderData, refetch } = useDashboard('owner', filters);
  // Another tenant (or a branch with no activity) gets an empty response.
  const isEmpty = !!data && data.metrics.length === 0 && data.series.length === 0;
  const { branches } = useBranch();

  const branchName = filters.branchId
    ? (branches.find((b) => b.id === filters.branchId)?.name ?? 'Selected branch')
    : 'All branches';

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-display text-3xl font-semibold text-carbon-900">
          Your gym, at a glance.
        </h1>
        <p className="mt-2 text-sm text-muted">
          {longDateFmt.format(new Date())} · {branchName}
        </p>
        <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <Link to={ROUTES.app.memberNew} className={buttonVariants({ variant: 'primary' })}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            Add member
          </Link>
          <div className="flex flex-wrap items-end gap-3">
            <DateRangeFilter />
            <BranchFilter />
          </div>
        </div>
      </header>

      {isError ? (
        <EmptyState
          icon={AlertTriangle}
          title="Could not load the dashboard"
          description="Check your connection and try again."
          action={
            <Button variant="secondary" onClick={() => void refetch()}>
              Retry
            </Button>
          }
        />
      ) : (
        <div
          aria-busy={isPending || isPlaceholderData}
          className={cn(
            'flex flex-col gap-6 transition-opacity',
            // Old numbers stay on screen while a new filter loads; dim them.
            isPlaceholderData && 'opacity-60',
          )}
        >
          {isPending ? (
            <OwnerKpiRowSkeleton />
          ) : isEmpty ? (
            <EmptyState
              icon={BarChart3}
              title="No numbers for this range yet"
              description="Once members check in and payments are recorded, they show up here. Try a longer date range or another branch."
            />
          ) : (
            <OwnerKpiRow metrics={data.metrics} warnings={data.warnings} />
          )}

          {isEmpty ? (
            <div className={SECTION_GRID}>
              <UpcomingSessionsCard isLoading={false} />
              <OwnerLists isLoading={false} metrics={[]} branchId={filters.branchId} />
            </div>
          ) : (
            <>
              <div className={SECTION_GRID}>
                <OwnerCharts
                  series={data?.series ?? []}
                  isLoading={isPending}
                  besideRevenue={<UpcomingSessionsCard isLoading={isPending} />}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <OwnerLists
                  isLoading={isPending}
                  metrics={data?.metrics ?? []}
                  branchId={filters.branchId}
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
