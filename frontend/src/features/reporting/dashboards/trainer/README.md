# Trainer dashboard

Owner: **Member 3**. Only the owner edits this folder.

## Data

`GET /api/v1/dashboards/trainer?from&to&branchId`, mocked in `../../mocks.ts`.
The numbers are the signed-in trainer's own.

| Key                      | Unit    | Notes                                   |
| ------------------------ | ------- | --------------------------------------- |
| `assigned_clients`       | count   | on the last day of the range            |
| `pt_sessions_completed`  | count   | in the range                            |
| `upcoming_sessions`      | count   | from today                              |
| `classes_taught`         | count   | in the range                            |
| `client_attendance_rate` | percent | unavailable in the mocks (with warning) |

Series: `pt_sessions_daily` (one point per day, last 31 days of the range).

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

export function TrainerDashboard() {
  const { filters } = useDashboardFilters();
  const { data, isPending } = useDashboard('trainer', filters);
  const { from, to } = filters;

  return (
    <DashboardLayout
      title="My dashboard"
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
        title="PT sessions per day"
        series={data?.series.filter((s) => s.key === 'pt_sessions_daily') ?? []}
        unit="count"
        loading={isPending}
      />
    </DashboardLayout>
  );
}
```

- The filters keep their value in the URL, so a refresh keeps them. They need no props.
- `KpiGrid` formats each metric by its unit, shows the change vs the previous period in words,
  and shows "Unavailable" plus the `warnings[]` message for a `null` value or a matching warning.
- Chart cards show "No data yet" when the series is missing or empty. Make a card wider with
  `className="md:col-span-2"` (or `xl:col-span-3` for the full row).
- Use `ListCard` for short lists (title, items, optional "View all" link). On `isError`, show a
  `WarningBanner` with a "Try again" button that calls `refetch()`.
- Dates are `YYYY-MM-DD` in Asia/Colombo.
- Keep this dashboard inside this folder.
