import { BarChartCard } from '../../components/BarChartCard';
import type { DashboardResponse } from '../../types';

export interface BusyHoursCardProps {
  data?: DashboardResponse;
  loading?: boolean;
  className?: string;
}

/** Check-ins by hour over the date range (series `checkins_by_hour`). */
export function BusyHoursCard({ data, loading = false, className }: BusyHoursCardProps) {
  return (
    <BarChartCard
      className={className}
      title="Busy hours"
      subtitle="Check-ins by hour"
      series={data?.series.filter((s) => s.key === 'checkins_by_hour') ?? []}
      unit="count"
      loading={loading}
    />
  );
}
