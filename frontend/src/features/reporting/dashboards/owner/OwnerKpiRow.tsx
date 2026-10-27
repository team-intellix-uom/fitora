import type { DashboardWarning, Metric } from '../../types';

import { OwnerKpiCard, OwnerKpiCardSkeleton } from './OwnerKpiCard';
import { OWNER_KPI_ORDER, orderMetrics, warningFor } from './ownerMetrics';

const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4';

interface OwnerKpiRowProps {
  metrics: Metric[];
  warnings: DashboardWarning[];
}

/**
 * The owner's headline numbers, in README order.
 * TODO(M5-4 PR2) replace with shared components (KpiGrid).
 */
export function OwnerKpiRow({ metrics, warnings }: OwnerKpiRowProps) {
  return (
    <ul aria-label="Key figures" className={GRID}>
      {orderMetrics(metrics).map((metric) => (
        <li key={metric.key} aria-label={metric.label}>
          <OwnerKpiCard metric={metric} warning={warningFor(metric.key, warnings)} />
        </li>
      ))}
    </ul>
  );
}

export function OwnerKpiRowSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading key figures" className={GRID}>
      {OWNER_KPI_ORDER.map((key) => (
        <OwnerKpiCardSkeleton key={key} />
      ))}
    </div>
  );
}
