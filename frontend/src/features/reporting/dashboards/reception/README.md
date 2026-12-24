# Reception dashboard

Owner: **Member 5**. Only the owner edits this folder.

## Data

`GET /api/v1/dashboards/reception?from&to&branchId`, mocked in `../../mocks.ts`.

| Key                    | Unit  | Notes                                   |
| ---------------------- | ----- | --------------------------------------- |
| `checkins_today`       | count | today, ignores the range                |
| `occupancy_now`        | count | right now, ignores the range            |
| `visits_period`        | count | in the range                            |
| `expiring_7d`          | count | from today                              |
| `followups_due`        | count | lead follow-ups due today               |
| `class_bookings_today` | count | unavailable in the mocks (with warning) |

Series: `checkins_by_hour` (x = `06:00` … `21:00`, the range's visits by hour).

## Usage

```tsx
import { useDashboard } from '../../api';
import { BarChartCard } from '../../components/BarChartCard';
import { BranchFilter } from '../../components/BranchFilter';
import { DashboardLayout } from '../../components/DashboardLayout';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { KpiGrid } from '../../components/KpiGrid';
import { formatDateLine } from '../../dates';
import { useDashboardFilters } from '../../useDashboardFilters';

export function ReceptionDashboard() {
  const { filters } = useDashboardFilters();
  const { data, isPending } = useDashboard('reception', filters);
  const { from, to } = filters;

  return (
    <DashboardLayout
      title="Reception"
      dateLine={from && to ? formatDateLine(from, to) : undefined}
      filters={
        <>
          <DateRangeFilter />
          <BranchFilter />
        </>
      }
      kpis={<KpiGrid data={data} loading={isPending} />}
    >
      <BarChartCard
        className="md:col-span-2"
        title="Check-ins by hour"
        series={data?.series.filter((s) => s.key === 'checkins_by_hour') ?? []}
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
