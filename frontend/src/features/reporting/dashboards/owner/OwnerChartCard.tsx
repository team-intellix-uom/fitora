import { BarChart3 } from 'lucide-react';
import type { ReactNode } from 'react';

import { Card, CardBody, CardHeader, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

interface OwnerChartCardProps {
  title: string;
  description?: ReactNode;
  isLoading?: boolean;
  /** False shows "No data yet" instead of the chart. */
  hasData: boolean;
  emptyMessage?: string;
  className?: string;
  children: ReactNode;
}

/**
 * A titled card around one chart, with loading and empty states.
 * TODO(M5-4 PR2) replace with shared components (chart cards).
 */
export function OwnerChartCard({
  title,
  description,
  isLoading,
  hasData,
  emptyMessage = 'Nothing to show for this range yet.',
  className,
  children,
}: OwnerChartCardProps) {
  return (
    <Card className={cn('flex flex-col', className)} aria-label={title} role="region">
      <CardHeader title={title} description={isLoading ? undefined : description} />
      <CardBody className="flex-1">
        {isLoading ? (
          <Skeleton className="h-52 w-full" />
        ) : hasData ? (
          children
        ) : (
          <div className="flex h-52 flex-col items-center justify-center gap-2 text-center">
            <BarChart3 aria-hidden="true" className="h-6 w-6 text-carbon-300" />
            <p className="text-sm font-medium text-carbon-900">No data yet</p>
            <p className="max-w-xs text-xs text-muted">{emptyMessage}</p>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
