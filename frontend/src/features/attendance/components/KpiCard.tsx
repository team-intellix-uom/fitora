import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { Card, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

interface KpiCardProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  isLoading?: boolean;
  className?: string;
}

/**
 * One headline number.
 * TODO(Member 3: F8): replace with the shared KpiCard from @/components/ui.
 */
export function KpiCard({ label, value, hint, icon: Icon, isLoading, className }: KpiCardProps) {
  return (
    <Card className={cn('flex items-start gap-4 p-5', className)}>
      {Icon && (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-primary">
          <Icon aria-hidden="true" className="h-5 w-5" />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-sm text-muted">{label}</p>
        {isLoading ? (
          <Skeleton className="mt-1 h-8 w-20" />
        ) : (
          <p className="mt-0.5 text-2xl font-semibold text-carbon-900">{value}</p>
        )}
        {hint && !isLoading && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
    </Card>
  );
}
