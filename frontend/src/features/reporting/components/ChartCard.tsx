import { BarChart3 } from 'lucide-react';
import type { ReactNode } from 'react';

import { Card, CardBody, CardHeader, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

import type { MetricUnit, Series } from '../types';

import { hasPoints, summariseSeries } from './chartTheme';

/** Props shared by LineChartCard and BarChartCard. */
export interface ChartCardProps {
  title: string;
  subtitle?: ReactNode;
  /** Series from DashboardResponse.series (one or two, sharing the same x values). */
  series: Series[];
  unit: MetricUnit;
  loading?: boolean;
  /** Chart height in px. */
  height?: number;
  emptyMessage?: string;
  className?: string;
}

interface ChartCardShellProps extends Omit<ChartCardProps, 'height'> {
  height: number;
  /** The chart itself; only rendered when there is data. */
  children: ReactNode;
}

/**
 * Titled card around one chart, with loading and "No data yet" states. The chart is
 * hidden from screen readers; a summary sentence carries the same information.
 */
export function ChartCardShell({
  title,
  subtitle,
  series,
  unit,
  loading = false,
  height,
  emptyMessage = 'Nothing to show for this range yet.',
  className,
  children,
}: ChartCardShellProps) {
  const empty = !hasPoints(series);

  return (
    <Card role="region" aria-label={title} className={cn('flex min-w-0 flex-col', className)}>
      <CardHeader title={title} description={subtitle} />
      <CardBody className="flex-1">
        {loading ? (
          <div role="status" aria-busy="true">
            <span className="sr-only">Loading {title}</span>
            <Skeleton className="w-full" style={{ height }} />
          </div>
        ) : empty ? (
          <div
            className="flex flex-col items-center justify-center gap-2 text-center"
            style={{ height }}
          >
            <BarChart3 aria-hidden="true" className="h-6 w-6 text-carbon-300" />
            <p className="text-body font-medium text-carbon-900">No data yet</p>
            <p className="max-w-xs text-caption text-muted">{emptyMessage}</p>
          </div>
        ) : (
          <figure className="m-0 print:break-inside-avoid">
            <div aria-hidden="true" style={{ height }}>
              {children}
            </div>
            <figcaption className="sr-only">{summariseSeries(series, unit)}</figcaption>
          </figure>
        )}
      </CardBody>
    </Card>
  );
}
