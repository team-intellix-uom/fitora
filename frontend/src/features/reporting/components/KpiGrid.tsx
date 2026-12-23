import { BarChart3 } from 'lucide-react';

import { Card, EmptyState, KpiCard, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

import { formatMetricValue, metricDelta, warningFor } from '../metricFormat';
import type { DashboardResponse } from '../types';

export interface KpiGridProps {
  /** The dashboard response; only `metrics` and `warnings` are read. */
  data?: DashboardResponse;
  loading?: boolean;
  /** Placeholder cards while loading. */
  skeletonCount?: number;
  emptyMessage?: string;
  className?: string;
}

const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4';

const UNAVAILABLE_FALLBACK = 'This number could not be calculated.';

/**
 * The headline numbers of a dashboard, one KpiCard per metric, in response order.
 * A metric is "Unavailable" when its value is null or the response has a warning with
 * its key; the warning's message is shown instead of a change.
 */
export function KpiGrid({
  data,
  loading = false,
  skeletonCount = 4,
  emptyMessage = 'There are no numbers for this range yet.',
  className,
}: KpiGridProps) {
  if (loading) {
    return (
      <div role="status" aria-busy="true" className={cn(GRID, className)}>
        <span className="sr-only">Loading key figures</span>
        {Array.from({ length: skeletonCount }, (_, i) => (
          <Card key={i} className="flex flex-col gap-3 p-6" data-testid="kpi-skeleton">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-9 w-32" />
            <Skeleton className="h-4 w-40" />
          </Card>
        ))}
      </div>
    );
  }

  const metrics = data?.metrics ?? [];
  if (!metrics.length) {
    return <EmptyState icon={BarChart3} title="No data yet" description={emptyMessage} />;
  }

  const warnings = data?.warnings ?? [];
  return (
    <ul aria-label="Key figures" className={cn(GRID, className)}>
      {metrics.map((metric) => {
        const warning = warningFor(metric.key, warnings);
        const { value } = metric;
        return (
          <li key={metric.key} className="min-w-0">
            {value === null || warning !== undefined ? (
              <KpiCard
                className="h-full"
                label={metric.label}
                value={<span className="text-muted">Unavailable</span>}
                description={
                  <span className="text-warning">{warning ?? UNAVAILABLE_FALLBACK}</span>
                }
              />
            ) : (
              <KpiCard
                className="h-full"
                label={metric.label}
                value={formatMetricValue(value, metric.unit)}
                delta={metricDelta(metric)}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
