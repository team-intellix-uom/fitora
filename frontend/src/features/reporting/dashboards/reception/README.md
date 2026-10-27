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
import { BranchFilter } from '../../components/BranchFilter';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { useDashboardFilters } from '../../useDashboardFilters';

export function ReceptionDashboard() {
  const { filters } = useDashboardFilters();
  const { data, isPending, isError, refetch } = useDashboard('reception', filters);

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <DateRangeFilter />
        <BranchFilter />
      </div>
      {/* skeleton while isPending, error state with refetch, then the numbers */}
    </>
  );
}
```

- The filters keep their value in the URL, so a refresh keeps them. They need no props.
- `metric.value === null` means the number is unavailable: show "Unavailable" and the matching
  `warnings[]` entry (same `key`), not 0.
- Change vs previous period: compare `value` with `previousValue` (same length, just before the range).
- Dates are `YYYY-MM-DD` in Asia/Colombo.
- Routes are added in part 2; keep this dashboard inside this folder.
