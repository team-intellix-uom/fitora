import { ArrowDownRight, ArrowRight, ArrowUpRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils/cn';

import { Card } from './Card';
import { Skeleton } from './Skeleton';

export interface KpiDelta {
  /** e.g. "12%" or "LKR 40,000". */
  value: string;
  trend: 'up' | 'down' | 'flat';
  /** e.g. "vs last month". */
  label?: string;
}

export interface KpiCardProps {
  label: string;
  value: ReactNode;
  description?: ReactNode;
  delta?: KpiDelta;
  icon?: LucideIcon;
  loading?: boolean;
  className?: string;
}

const TREND = {
  up: { icon: ArrowUpRight, word: 'up', className: 'text-success' },
  down: { icon: ArrowDownRight, word: 'down', className: 'text-danger' },
  flat: { icon: ArrowRight, word: '', className: 'text-muted' },
} as const;

/**
 * Figma kpi-card.png: muted label, large value, muted caption on a radius-12 card.
 * `delta` and `icon` are derived (not drawn). The trend is always spelled out in text.
 */
export function KpiCard({
  label,
  value,
  description,
  delta,
  icon: Icon,
  loading = false,
  className,
}: KpiCardProps) {
  const trend = delta ? TREND[delta.trend] : undefined;

  return (
    <Card className={cn('flex flex-col gap-2 p-6', className)} aria-busy={loading || undefined}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-body text-muted">{label}</p>
        {Icon && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-primary">
            <Icon aria-hidden="true" className="h-5 w-5" />
          </span>
        )}
      </div>

      {loading ? (
        <>
          <span className="sr-only">Loading {label}</span>
          <Skeleton className="h-9 w-32" />
          {description && <Skeleton className="h-4 w-48" />}
        </>
      ) : (
        <>
          <p className="text-heading font-bold text-carbon-900">{value}</p>
          {delta && trend && (
            <p className={cn('flex items-center gap-1 text-body font-medium', trend.className)}>
              <trend.icon aria-hidden="true" className="h-4 w-4" />
              {delta.trend !== 'flat' && <span className="sr-only">{trend.word}</span>}
              <span>
                {delta.trend === 'flat' ? 'No change' : delta.value}
                {delta.label && <span className="font-normal text-muted"> {delta.label}</span>}
              </span>
            </p>
          )}
          {description && <p className="text-body text-muted">{description}</p>}
        </>
      )}
    </Card>
  );
}
