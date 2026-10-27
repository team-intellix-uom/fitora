import { AlertTriangle, ArrowDown, ArrowUp, Minus } from 'lucide-react';

import { Card, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils/cn';
import { formatPercent } from '@/lib/utils/format';

import type { Metric } from '../../types';

import { formatMetricValue, metricChange, type MetricChange } from './ownerMetrics';

/** Metrics where a rise is bad news, so the change is coloured the other way round. */
const LOWER_IS_BETTER = new Set(['expiring_30d', 'expiring_7d', 'outstanding_amount']);

const CHANGE_ICON = { up: ArrowUp, down: ArrowDown, flat: Minus } as const;

function ChangeHint({ change, lowerIsBetter }: { change: MetricChange; lowerIsBetter: boolean }) {
  const Icon = CHANGE_ICON[change.direction];
  const good = change.direction === (lowerIsBetter ? 'down' : 'up');
  const bad = change.direction === (lowerIsBetter ? 'up' : 'down');
  return (
    <p
      className={cn(
        'mt-1 flex items-center gap-1 text-xs',
        good ? 'text-success' : bad ? 'text-danger' : 'text-muted',
      )}
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
      <span>
        {change.direction === 'flat' ? 'No change' : formatPercent(change.ratio)} vs previous period
      </span>
    </p>
  );
}

interface OwnerKpiCardProps {
  metric: Metric;
  /** The `warnings[]` message for this metric, shown when it is unavailable. */
  warning?: string;
}

/**
 * One headline number with its change vs the previous period.
 * TODO(M5-4 PR2) replace with shared components (KpiCard is Member 3's, F8).
 */
export function OwnerKpiCard({ metric, warning }: OwnerKpiCardProps) {
  const change = metricChange(metric.value, metric.previousValue);

  return (
    <Card className="h-full p-5">
      <p className="text-sm text-muted">{metric.label}</p>
      {metric.value === null ? (
        <>
          <p className="mt-2 text-2xl font-semibold text-muted">Unavailable</p>
          <p className="mt-1 flex items-start gap-1 text-xs text-warning">
            <AlertTriangle aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" />
            <span>{warning ?? 'This number could not be calculated.'}</span>
          </p>
        </>
      ) : (
        <>
          <p className="mt-2 text-3xl font-semibold text-carbon-900">
            {formatMetricValue(metric.value, metric.unit)}
          </p>
          {change && <ChangeHint change={change} lowerIsBetter={LOWER_IS_BETTER.has(metric.key)} />}
        </>
      )}
    </Card>
  );
}

/** Placeholder card while the numbers load. */
export function OwnerKpiCardSkeleton() {
  return (
    <Card className="h-full p-5" aria-hidden="true">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-3 h-8 w-24" />
      <Skeleton className="mt-2 h-3 w-36" />
    </Card>
  );
}
