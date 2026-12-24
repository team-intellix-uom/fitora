import type { ReactNode } from 'react';

import { PageHeader } from '@/components/common';
import { cn } from '@/lib/utils/cn';

export interface DashboardLayoutProps {
  title: string;
  /** e.g. formatDateLine(filters.from, filters.to). */
  dateLine?: ReactNode;
  /** DateRangeFilter, BranchFilter… */
  filters?: ReactNode;
  /** Shown above the grid at full width, usually a KpiGrid. */
  kpis?: ReactNode;
  /**
   * Cards in a grid: one column on mobile (390), two on tablet (768), three on desktop
   * (1440). Give a card `md:col-span-2` or `xl:col-span-3` to make it wider.
   */
  children?: ReactNode;
  className?: string;
}

/** Page frame of every role dashboard: header (title, date line, filters), KPIs, cards. */
export function DashboardLayout({
  title,
  dateLine,
  filters,
  kpis,
  children,
  className,
}: DashboardLayoutProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-6', className)}>
      <PageHeader
        className="mb-0"
        title={title}
        description={dateLine}
        actions={
          filters && (
            <div role="group" aria-label="Filters" className="flex flex-wrap items-end gap-3">
              {filters}
            </div>
          )
        }
      />
      {kpis}
      {children && (
        <div
          data-testid="dashboard-grid"
          className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0"
        >
          {children}
        </div>
      )}
    </div>
  );
}
