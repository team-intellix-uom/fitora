# Platform dashboard

Owner: **Member 1**. Only the owner edits this folder.

## Data

`GET /api/v1/dashboards/platform?from&to`, mocked in `../../mocks.ts`.
For SUPER_ADMIN, across all tenants; not tenant-scoped, so there is no branch filter
(`branchId` is ignored).

| Key                 | Unit    | Notes                                   |
| ------------------- | ------- | --------------------------------------- |
| `active_tenants`    | count   | on the last day of the range            |
| `new_tenants`       | count   | signed up in the range                  |
| `total_members`     | count   | across tenants, last day of the range   |
| `platform_revenue`  | LKR     | subscription revenue in the range       |
| `tenant_churn_rate` | percent | unavailable in the mocks (with warning) |

Series: `new_tenants_daily` (one point per day, last 31 days of the range).

## Usage

```tsx
import { useDashboard } from '../../api';
import { BarChartCard } from '../../components/BarChartCard';
import { DashboardLayout } from '../../components/DashboardLayout';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { KpiGrid } from '../../components/KpiGrid';
import { formatDateLine } from '../../dates';
import { useDashboardFilters } from '../../useDashboardFilters';

export function PlatformDashboard() {
  const { filters } = useDashboardFilters();
  const { data, isPending } = useDashboard('platform', filters);
  const { from, to } = filters;

  return (
    <DashboardLayout
      title="Platform"
      dateLine={from && to ? formatDateLine(from, to) : undefined}
      filters={<DateRangeFilter />}
      kpis={<KpiGrid data={data} loading={isPending} />}
    >
      <BarChartCard
        className="md:col-span-2"
        title="New tenants per day"
        series={data?.series.filter((s) => s.key === 'new_tenants_daily') ?? []}
        unit="count"
        loading={isPending}
      />
    </DashboardLayout>
  );
}
```

- The date filter keeps its value in the URL, so a refresh keeps it. It needs no props.
- `KpiGrid` formats each metric by its unit, shows the change vs the previous period in words,
  and shows "Unavailable" plus the `warnings[]` message for a `null` value or a matching warning.
- Chart cards show "No data yet" when the series is missing or empty. Make a card wider with
  `className="md:col-span-2"` (or `xl:col-span-3` for the full row).
- Use `ListCard` for short lists (title, items, optional "View all" link). On `isError`, show a
  `WarningBanner` with a "Try again" button that calls `refetch()`.
- Money is LKR; dates are `YYYY-MM-DD` in Asia/Colombo.
- Whether this endpoint moves under `/api/v1/platform/**` is an open request in docs/contracts.md.
- Keep this dashboard inside this folder.
