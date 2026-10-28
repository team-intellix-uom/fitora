import type { ReactNode } from 'react';

import { formatLKR, formatNumber } from '@/lib/utils/format';

import type { Series } from '../../types';

import { BarChart } from './charts/BarChart';
import { OwnerChartCard } from './OwnerChartCard';
import { findSeries, formatCompactLKR, formatSeriesX, OWNER_SERIES } from './ownerMetrics';

const hasPoints = (s: Series | undefined): s is Series => !!s && s.points.length > 0;

/** "12 Oct – 27 Oct" for a daily series. */
function rangeOf(series: Series): string {
  const first = series.points[0]?.x;
  const last = series.points.at(-1)?.x;
  if (!first || !last) return '';
  return first === last ? formatSeriesX(first) : `${formatSeriesX(first)} – ${formatSeriesX(last)}`;
}

interface OwnerChartsProps {
  series: Series[];
  isLoading: boolean;
  /** One-column card placed right of the revenue chart (Upcoming sessions in the Figma). */
  besideRevenue?: ReactNode;
}

/**
 * Revenue trend (wide), then check-ins by hour and new members vs conversions.
 * A series the response does not have shows "No data yet", never made-up bars.
 */
export function OwnerCharts({ series, isLoading, besideRevenue }: OwnerChartsProps) {
  const revenue = findSeries(OWNER_SERIES.revenue, series);
  const checkins = findSeries(OWNER_SERIES.checkinsByHour, series);
  const growth = [
    findSeries(OWNER_SERIES.newMembers, series),
    findSeries(OWNER_SERIES.conversions, series),
  ].filter(hasPoints);

  return (
    <>
      <OwnerChartCard
        title="Revenue"
        description={hasPoints(revenue) ? `${revenue.label} · ${rangeOf(revenue)}` : undefined}
        isLoading={isLoading}
        hasData={hasPoints(revenue)}
        className="lg:col-span-2"
      >
        {hasPoints(revenue) && (
          <BarChart
            label={revenue.label}
            series={[revenue]}
            formatValue={formatLKR}
            formatTick={formatCompactLKR}
            formatX={formatSeriesX}
          />
        )}
      </OwnerChartCard>

      {besideRevenue}

      <OwnerChartCard
        title="Check-ins by hour"
        description={hasPoints(checkins) ? checkins.label : undefined}
        isLoading={isLoading}
        hasData={hasPoints(checkins)}
        emptyMessage="Hourly check-ins are not part of the owner dashboard data yet."
      >
        {hasPoints(checkins) && (
          <BarChart label={checkins.label} series={[checkins]} formatValue={formatNumber} />
        )}
      </OwnerChartCard>

      <OwnerChartCard
        title="New members vs conversions"
        description={growth[0] ? `Per day · ${rangeOf(growth[0])}` : undefined}
        isLoading={isLoading}
        hasData={growth.length > 0}
        emptyMessage="New member and lead conversion trends are not part of the owner dashboard data yet."
        className="lg:col-span-2"
      >
        {growth.length > 0 && (
          <BarChart
            label="New members vs conversions"
            series={growth}
            formatValue={formatNumber}
            formatX={formatSeriesX}
          />
        )}
      </OwnerChartCard>
    </>
  );
}
