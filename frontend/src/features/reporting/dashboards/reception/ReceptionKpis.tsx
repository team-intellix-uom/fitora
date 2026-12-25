import { KpiGrid } from '../../components/KpiGrid';
import type { DashboardResponse } from '../../types';

import { RECEPTION_KPI_KEYS, pickMetrics, type ReceptionKpiKey } from './receptionData';

export interface ReceptionKpisProps {
  data?: DashboardResponse;
  loading?: boolean;
  /** The metrics to show, in order; defaults to all reception KPIs. */
  keys?: readonly ReceptionKpiKey[];
  className?: string;
}

/** The reception headline numbers (check-ins today, inside now, visits, expiring, follow-ups). */
export function ReceptionKpis({
  data,
  loading = false,
  keys = RECEPTION_KPI_KEYS,
  className,
}: ReceptionKpisProps) {
  return (
    <KpiGrid
      data={pickMetrics(data, keys)}
      loading={loading}
      skeletonCount={keys.length}
      className={className}
    />
  );
}
