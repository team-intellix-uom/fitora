import { FlaskConical } from 'lucide-react';

import { ROUTES } from '@/app/router/routes';
import { Button, EmptyState, WarningBanner } from '@/components/ui';
import { formatLKR } from '@/lib/utils/format';
import { isMockApiEnabled } from '@/mocks/enabled';

import { useDashboard } from '../api';
import { BarChartCard } from '../components/BarChartCard';
import { BranchFilter } from '../components/BranchFilter';
import { DashboardLayout } from '../components/DashboardLayout';
import { DateRangeFilter } from '../components/DateRangeFilter';
import { KpiGrid } from '../components/KpiGrid';
import { LineChartCard } from '../components/LineChartCard';
import { ListCard } from '../components/ListCard';
import { ReportPage, type ReportColumn } from '../components/ReportPage';
import { formatDateLine } from '../dates';
import { formatMetricValue } from '../metricFormat';
import type { SeriesPoint } from '../types';
import { useDashboardFilters } from '../useDashboardFilters';

const REVENUE_COLUMNS: ReportColumn<SeriesPoint>[] = [
  { id: 'date', header: 'Date', cell: (p) => p.x, csv: (p) => p.x },
  {
    id: 'revenue',
    header: 'Revenue',
    cell: (p) => formatLKR(p.y),
    csv: (p) => p.y,
    csvHeader: 'revenue_lkr',
    align: 'right',
  },
];

/**
 * Dev-only page (/app/reports/preview, mock API on) showing every shared reporting
 * component with the owner mock data, plus their loading and empty states.
 */
export default function ReportsPreviewPage() {
  if (!isMockApiEnabled()) {
    return (
      <EmptyState
        icon={FlaskConical}
        title="Preview not available"
        description="This page only runs with the mock API (VITE_USE_MOCKS=true)."
      />
    );
  }
  return <Preview />;
}

function Preview() {
  const { filters } = useDashboardFilters();
  const { data, isPending, isError, refetch } = useDashboard('owner', filters);
  const { from, to } = filters;
  const dateLine = from && to ? formatDateLine(from, to) : undefined;
  const revenue = data?.series.filter((s) => s.key === 'revenue_daily') ?? [];

  return (
    <div className="flex min-w-0 flex-col gap-10">
      <DashboardLayout
        title="Reporting components"
        dateLine={dateLine}
        filters={
          <>
            <DateRangeFilter />
            <BranchFilter />
          </>
        }
        kpis={
          isError ? (
            <WarningBanner
              variant="danger"
              title="Couldn't load the owner dashboard"
              action={
                <Button variant="secondary" size="sm" onClick={() => void refetch()}>
                  Try again
                </Button>
              }
            >
              Something went wrong. Please try again.
            </WarningBanner>
          ) : (
            <KpiGrid data={data} loading={isPending} />
          )
        }
      >
        <LineChartCard
          className="md:col-span-2"
          title="Revenue per day (line)"
          subtitle="LineChartCard"
          series={revenue}
          unit="LKR"
          loading={isPending}
        />
        <ListCard
          title="Key figures as a list"
          subtitle="ListCard"
          loading={isPending}
          action={{ label: 'All reports', to: ROUTES.app.reports }}
          items={data?.metrics.map((m) => ({
            id: m.key,
            primary: m.label,
            secondary: m.key,
            meta: m.value === null ? 'Unavailable' : formatMetricValue(m.value, m.unit),
          }))}
        />
        <BarChartCard
          className="md:col-span-2"
          title="Revenue per day (bar)"
          subtitle="BarChartCard"
          series={revenue}
          unit="LKR"
          loading={isPending}
        />
        <BarChartCard
          title="Empty chart"
          subtitle="BarChartCard without data"
          series={[]}
          unit="count"
        />
      </DashboardLayout>

      <section aria-labelledby="preview-states" className="flex flex-col gap-4">
        <h2 id="preview-states" className="text-section font-semibold text-carbon-900">
          Loading and empty states
        </h2>
        <KpiGrid loading skeletonCount={4} />
        <KpiGrid data={{ metrics: [], series: [], warnings: [] }} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
          <LineChartCard title="Loading chart" series={[]} unit="LKR" loading />
          <ListCard title="Loading list" items={undefined} loading />
          <ListCard title="Empty list" items={[]} emptyMessage="Nothing to show." />
        </div>
      </section>

      <section aria-label="Report page preview">
        <ReportPage<SeriesPoint>
          title="Revenue by day"
          description="ReportPage with the owner revenue series: CSV export and print."
          columns={REVENUE_COLUMNS}
          rows={revenue[0]?.points}
          getRowId={(p) => p.x}
          loading={isPending}
          error={isError || undefined}
          onRetry={() => void refetch()}
          csvFileName={`revenue-${from ?? 'start'}-${to ?? 'today'}.csv`}
          printSubtitle={dateLine}
        />
      </section>
    </div>
  );
}
