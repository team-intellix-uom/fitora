# Owner dashboard

Owner: **Member 2**. Only the owner edits this folder.

## Data

`GET /api/v1/dashboards/owner?from&to&branchId`, mocked in `../../mocks.ts`.

| Key                    | Unit    | Notes                                   |
| ---------------------- | ------- | --------------------------------------- |
| `active_members`       | count   | on the last day of the range            |
| `new_members`          | count   | joined in the range                     |
| `revenue`              | LKR     | in the range                            |
| `visits_period`        | count   | in the range                            |
| `expiring_30d`         | count   | from today                              |
| `lead_conversion_rate` | percent | CRM; `null` + warning when no leads were created in the range. Still `unavailable(...)` in the reporting mock (request to Member 5 in `docs/contracts.md`) |
| `followups_due`        | count   | CRM; a "now" number (range ignored, no previous value). Not in the owner mock yet |

Series: `revenue_daily` (one point per day, last 31 days of the range).

Lists: **Overdue follow-ups** (`OverdueFollowUpsCard.tsx`) is not in the dashboard response. It
reads `useFollowUpQueueQuery({ due: 'OVERDUE', size: 5, branchId })` from `@/features/crm`
(`GET /leads/followups`). It follows the branch filter (`'ALL'` for all branches, since no
`branchId` would mean the `X-Branch-Id` branch only); the date range does not apply (overdue =
now).

## Usage

```tsx
import { useDashboard } from '../../api';
import { BranchFilter } from '../../components/BranchFilter';
import { DashboardLayout } from '../../components/DashboardLayout';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { KpiGrid } from '../../components/KpiGrid';
import { LineChartCard } from '../../components/LineChartCard';
import { formatDateLine } from '../../dates';
import { useDashboardFilters } from '../../useDashboardFilters';

export function OwnerDashboard() {
  const { filters } = useDashboardFilters();
  const { data, isPending } = useDashboard('owner', filters);
  const { from, to } = filters;

  return (
    <DashboardLayout
      title="Dashboard"
      dateLine={from && to ? formatDateLine(from, to) : undefined}
      filters={
        <>
          <DateRangeFilter />
          <BranchFilter />
        </>
      }
      kpis={<KpiGrid data={data} loading={isPending} />}
    >
      <LineChartCard
        className="md:col-span-2"
        title="Revenue per day"
        series={data?.series.filter((s) => s.key === 'revenue_daily') ?? []}
        unit="LKR"
        loading={isPending}
      />
    </DashboardLayout>
  );
}
```

- The filters keep their value in the URL, so a refresh keeps them. They need no props.
- `KpiGrid` formats each metric by its unit, shows the change vs the previous period in words,
  and shows "Unavailable" plus the `warnings[]` message for a `null` value or a matching warning.
  It keeps the response order, so sort `data.metrics` first if you need `OWNER_KPI_ORDER`.
- Chart cards show "No data yet" when the series is missing or empty. Make a card wider with
  `className="md:col-span-2"` (or `xl:col-span-3` for the full row).
- Use `ListCard` for short lists (title, items, optional "View all" link). On `isError`, show a
  `WarningBanner` with a "Try again" button that calls `refetch()`.
- The `TODO(M5-4 PR2)` local copies map to the shared parts: `OwnerKpiCard`/`OwnerKpiRow` →
  `KpiGrid`, `OwnerChartCard` + `charts/BarChart` → `BarChartCard`/`LineChartCard`,
  `OwnerListCard` → `ListCard`.
- Money is LKR; dates are `YYYY-MM-DD` in Asia/Colombo.
- Keep this dashboard inside this folder.
