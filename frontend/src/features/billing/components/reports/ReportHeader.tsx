import type { ReactNode } from 'react';

import { PageHeader } from '@/components/common';

import { BillingTabs } from '../BillingTabs';

import { ReportTabs } from './ReportTabs';

/** Page header + Billing tabs + report switcher, shared by every report page. */
export function ReportHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <>
      <PageHeader
        title={title}
        eyebrow="Billing reports"
        description={description}
        actions={actions}
      />
      <BillingTabs />
      <ReportTabs />
    </>
  );
}

/** Filter row above a report; hidden when printing. */
export function ReportFilters({ children }: { children: ReactNode }) {
  return (
    <section
      aria-label="Filters"
      className="mb-4 grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4 print:hidden"
    >
      {children}
    </section>
  );
}
