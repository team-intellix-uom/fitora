import { AlertTriangle } from 'lucide-react';

import { Button, EmptyState, Skeleton } from '@/components/ui';

import { useDashboard } from '../../api';
import { BranchFilter } from '../../components/BranchFilter';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { useDashboardFilters } from '../../useDashboardFilters';

import { formatMetricValue, orderMetrics, warningFor } from './ownerMetrics';

/** The owner's dashboard: filters, KPIs, charts and lists for one range and branch. */
export function OwnerDashboard() {
  const { filters } = useDashboardFilters();
  const { data, isPending, isError, refetch } = useDashboard('owner', filters);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-3">
        <DateRangeFilter />
        <BranchFilter />
      </div>

      {isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : isError ? (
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
        // TODO(M2-7 stage b): placeholder until the KPI row lands.
        <dl className="grid grid-cols-2 gap-3">
          {orderMetrics(data.metrics).map((m) => (
            <div key={m.key}>
              <dt>{m.label}</dt>
              <dd>
                {m.value === null
                  ? `Unavailable${warningFor(m.key, data.warnings) ? `: ${warningFor(m.key, data.warnings)}` : ''}`
                  : formatMetricValue(m.value, m.unit)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
